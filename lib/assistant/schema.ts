import { z } from "zod";
import { EQUIPMENT, LAYOUTS } from "../config";

// What we ask the model (or the rule based parser) to pull out of one message.
// Every field is nullable on purpose: "not mentioned" must be distinguishable
// from a value, otherwise a follow up like "4 people" would wipe the date.
export const ExtractionSchema = z.object({
  date: z
    .string()
    .nullable()
    .describe("The requested date as YYYY-MM-DD, or null if the message does not give a usable date."),
  dateProblem: z
    .string()
    .nullable()
    .describe(
      "If the user mentioned a date that cannot be pinned to one day (e.g. '03/04', 'next week', 'this weekend'), a short explanation. Otherwise null.",
    ),
  fromHour: z
    .number()
    .int()
    .min(0)
    .max(23)
    .nullable()
    .describe("Earliest start hour on a 24 hour clock. 'after 3 pm' -> 15. Null if no time was mentioned."),
  anyTime: z.boolean().describe("True only if the user said any time / whenever / all day."),
  capacity: z
    .number()
    .int()
    .min(1)
    .max(200)
    .nullable()
    .describe("Number of people. Null if not mentioned."),
  equipment: z.array(z.enum(EQUIPMENT)).describe("Equipment the user explicitly asked for. Empty if none."),
  layout: z.enum(LAYOUTS).nullable().describe("Room layout if the user asked for one, else null."),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

export type CollectedFields = {
  date?: string;
  fromHour?: number;
  capacity?: number;
  equipment?: string[];
  layout?: string;
};

export type UnresolvedField = {
  field: "date" | "time" | "capacity";
  reason: "missing" | "ambiguous" | "invalid";
  detail?: string;
};

export const emptyExtraction: Extraction = {
  date: null,
  dateProblem: null,
  fromHour: null,
  anyTime: false,
  capacity: null,
  equipment: [],
  layout: null,
};
