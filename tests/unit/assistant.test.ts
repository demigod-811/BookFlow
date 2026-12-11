import { describe, expect, it } from "vitest";
import { mergeExtraction } from "@/lib/assistant/merge";
import { extractWithRules } from "@/lib/assistant/rules";
import { emptyExtraction, type Extraction } from "@/lib/assistant/schema";
import { addDays, today } from "@/lib/time";

const extraction = (over: Partial<Extraction>): Extraction => ({ ...emptyExtraction, ...over });

describe("rule based extraction", () => {
  it("reads 'a room for four after 3 pm'", () => {
    const r = extractWithRules("Find a room for four after 3 pm");
    expect(r.capacity).toBe(4);
    expect(r.fromHour).toBe(15);
    expect(r.date).toBeNull();
  });

  it("reads tomorrow and digits", () => {
    const r = extractWithRules("room for 6 people tomorrow from 10am");
    expect(r.capacity).toBe(6);
    expect(r.fromHour).toBe(10);
    expect(r.date).toBe(addDays(today(), 1));
  });

  it("treats small hours without am/pm as afternoon", () => {
    expect(extractWithRules("after 2").fromHour).toBe(14);
  });

  it("flags an ambiguous numeric date instead of guessing", () => {
    const r = extractWithRules("book it for 03/04/2030");
    expect(r.date).toBeNull();
    expect(r.dateProblem).toMatch(/could mean/);
  });

  it("flags vague dates", () => {
    expect(extractWithRules("sometime next week").dateProblem).toBeTruthy();
  });

  it("takes a bare number as the answer when capacity is what was asked", () => {
    expect(extractWithRules("4", ["capacity"]).capacity).toBe(4);
    expect(extractWithRules("4", []).capacity).toBeNull();
  });

  it("picks up equipment", () => {
    expect(extractWithRules("need a projector and a whiteboard").equipment).toEqual(["projector", "whiteboard"]);
  });
});

describe("mergeExtraction", () => {
  it("keeps earlier values when the reply only supplies one field", () => {
    const turn1 = mergeExtraction({}, extraction({ capacity: 4, fromHour: 15 }));
    expect(turn1.collected).toEqual({ capacity: 4, fromHour: 15 });
    expect(turn1.unresolved.map((u) => u.field)).toEqual(["date"]);

    const turn2 = mergeExtraction(turn1.collected, extraction({ date: addDays(today(), 1) }));
    expect(turn2.collected).toEqual({ capacity: 4, fromHour: 15, date: addDays(today(), 1) });
    expect(turn2.unresolved).toEqual([]);
  });

  it("only overwrites a field when the reply supplies a new value for it", () => {
    const first = { date: addDays(today(), 1), fromHour: 15, capacity: 4 };
    const { collected } = mergeExtraction(first, extraction({ capacity: 6 }));
    expect(collected).toEqual({ ...first, capacity: 6 });
  });

  it("stores a date problem as unresolved and drops the unusable date", () => {
    const { collected, unresolved } = mergeExtraction(
      { capacity: 4, fromHour: 15 },
      extraction({ dateProblem: "03/04 could be two days" }),
    );
    expect(collected.date).toBeUndefined();
    expect(collected.capacity).toBe(4);
    expect(unresolved).toEqual([{ field: "date", reason: "ambiguous", detail: "03/04 could be two days" }]);
  });

  it("marks a past date as invalid", () => {
    const { unresolved } = mergeExtraction({ capacity: 2, fromHour: 9 }, extraction({ date: addDays(today(), -3) }));
    expect(unresolved[0]).toMatchObject({ field: "date", reason: "invalid" });
  });

  it("rejects a group bigger than the largest room", () => {
    const { unresolved, collected } = mergeExtraction({}, extraction({ capacity: 80 }));
    expect(collected.capacity).toBeUndefined();
    expect(unresolved.find((u) => u.field === "capacity")?.reason).toBe("invalid");
  });

  it("any time means from opening", () => {
    expect(mergeExtraction({}, extraction({ anyTime: true })).collected.fromHour).toBe(8);
  });

  it("adds equipment instead of replacing it", () => {
    const { collected } = mergeExtraction({ equipment: ["projector"] }, extraction({ equipment: ["whiteboard"] }));
    expect(collected.equipment).toEqual(["projector", "whiteboard"]);
  });
});
