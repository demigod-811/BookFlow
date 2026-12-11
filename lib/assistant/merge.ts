import { MAX_CAPACITY, OPEN_HOUR } from "../config";
import { parseDateInput } from "../validation";
import type { CollectedFields, Extraction, UnresolvedField } from "./schema";

/**
 * Folds one turn's extraction into what we already know.
 *
 * The rule that matters: a field is only overwritten when the new message
 * actually supplied it. "we are 4 people" must not touch the date we got
 * in the first turn.
 */
export function mergeExtraction(
  previous: CollectedFields,
  extracted: Extraction,
): { collected: CollectedFields; unresolved: UnresolvedField[] } {
  const collected: CollectedFields = { ...previous };
  const unresolved: UnresolvedField[] = [];

  // ---- date ----
  if (extracted.dateProblem) {
    // user tried to give a date but it can't be pinned down -> keep nothing for date
    delete collected.date;
    unresolved.push({ field: "date", reason: "ambiguous", detail: extracted.dateProblem });
  } else if (extracted.date) {
    const parsed = parseDateInput(extracted.date);
    if (parsed.ok) {
      collected.date = parsed.date;
    } else {
      delete collected.date;
      unresolved.push({
        field: "date",
        reason: parsed.code === "AMBIGUOUS_DATE" ? "ambiguous" : "invalid",
        detail: parsed.message,
      });
    }
  }

  // ---- time ----
  if (extracted.anyTime) {
    collected.fromHour = OPEN_HOUR;
  } else if (extracted.fromHour !== null) {
    collected.fromHour = Math.max(extracted.fromHour, OPEN_HOUR);
  }

  // ---- capacity ----
  if (extracted.capacity !== null) {
    if (extracted.capacity > MAX_CAPACITY) {
      delete collected.capacity;
      unresolved.push({
        field: "capacity",
        reason: "invalid",
        detail: `Our biggest room fits ${MAX_CAPACITY} people, so ${extracted.capacity} is too many for one booking.`,
      });
    } else {
      collected.capacity = extracted.capacity;
    }
  }

  // ---- extras: only ever added to ----
  if (extracted.equipment.length > 0) {
    collected.equipment = [...new Set([...(collected.equipment ?? []), ...extracted.equipment])];
  }
  if (extracted.layout) collected.layout = extracted.layout;

  // ---- anything still missing ----
  const has = (f: UnresolvedField["field"]) => unresolved.some((u) => u.field === f);
  if (collected.date === undefined && !has("date")) unresolved.push({ field: "date", reason: "missing" });
  if (collected.fromHour === undefined) unresolved.push({ field: "time", reason: "missing" });
  if (collected.capacity === undefined && !has("capacity")) {
    unresolved.push({ field: "capacity", reason: "missing" });
  }

  return { collected, unresolved };
}
