import { describe, expect, it } from "vitest";
import { addDays, today } from "@/lib/time";
import { AppError, makeSlotId, parseDateInput, parseSlotId, validateSearch } from "@/lib/validation";

const tomorrow = () => addDays(today(), 1);

describe("parseDateInput", () => {
  it("accepts ISO dates inside the booking window", () => {
    expect(parseDateInput(tomorrow())).toEqual({ ok: true, date: tomorrow() });
  });

  it("understands today and tomorrow", () => {
    expect(parseDateInput("Today")).toEqual({ ok: true, date: today() });
    expect(parseDateInput(" tomorrow ")).toEqual({ ok: true, date: tomorrow() });
  });

  it("refuses dates that can be read two ways", () => {
    const r = parseDateInput("03/04/2030");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("AMBIGUOUS_DATE");
      expect(r.candidates).toEqual(["2030-04-03", "2030-03-04"]);
    }
  });

  it("does not call 05/05/2030 ambiguous", () => {
    const r = parseDateInput("05/05/2030");
    // both readings are the same day, so the only failure left is the booking window
    expect(r.ok === false && r.code).not.toBe("AMBIGUOUS_DATE");
  });

  it("rejects impossible dates", () => {
    const r = parseDateInput("2026-02-30");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("INVALID_DATE");
  });

  it("rejects the past and dates too far ahead", () => {
    const past = parseDateInput(addDays(today(), -1));
    const far = parseDateInput(addDays(today(), 60));
    expect(past.ok === false && past.code).toBe("DATE_OUT_OF_RANGE");
    expect(far.ok === false && far.code).toBe("DATE_OUT_OF_RANGE");
  });

  it("rejects free text", () => {
    const r = parseDateInput("sometime next month");
    expect(r.ok === false && r.code).toBe("INVALID_DATE");
  });
});

describe("validateSearch", () => {
  it("fills defaults", () => {
    expect(validateSearch({ date: tomorrow() })).toEqual({
      date: tomorrow(),
      fromHour: 8,
      capacity: 1,
      equipment: [],
      layout: undefined,
      roomSlug: undefined,
    });
  });

  it("accepts numbers sent as strings (form fields)", () => {
    const c = validateSearch({ date: tomorrow(), fromHour: "15", capacity: "4" });
    expect(c.fromHour).toBe(15);
    expect(c.capacity).toBe(4);
  });

  it("treats an early start as opening time", () => {
    expect(validateSearch({ date: tomorrow(), fromHour: 5 }).fromHour).toBe(8);
  });

  it("reports every bad field at once", () => {
    try {
      validateSearch({ date: tomorrow(), capacity: 0, equipment: ["jetpack"] });
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      const err = e as AppError;
      expect(err.code).toBe("INVALID_REQUEST");
      expect(err.status).toBe(400);
      expect(err.extra.issues?.map((i) => i.field)).toEqual(["capacity", "equipment.0"]);
    }
  });

  it("rejects a missing date", () => {
    expect(() => validateSearch({ capacity: 3 })).toThrow(AppError);
  });

  it("rejects a decimal capacity", () => {
    expect(() => validateSearch({ date: tomorrow(), capacity: 2.5 })).toThrow(/valid/);
  });
});

describe("slot ids", () => {
  it("round trips", () => {
    const id = makeSlotId("studio-a", "2030-01-15", 9);
    expect(id).toBe("studio-a_2030-01-15_09");
    expect(parseSlotId(id)).toEqual({ roomSlug: "studio-a", date: "2030-01-15", hour: 9 });
  });

  it("rejects malformed ids and out of hours slots", () => {
    expect(() => parseSlotId("nonsense")).toThrow(AppError);
    expect(() => parseSlotId("studio-a_2030-02-31_10")).toThrow(AppError);
    expect(() => parseSlotId("studio-a_2030-01-15_22")).toThrow(/opening hours/);
  });
});
