import { z } from "zod";
import {
  BOOKING_HORIZON_DAYS,
  CLOSE_HOUR,
  EQUIPMENT,
  LAYOUTS,
  MAX_CAPACITY,
  OPEN_HOUR,
} from "./config";
import { addDays, isRealDate, lastBookableDate, today } from "./time";

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

export type ErrorCode =
  | "INVALID_REQUEST"
  | "AMBIGUOUS_DATE"
  | "INVALID_DATE"
  | "DATE_OUT_OF_RANGE"
  | "NOT_FOUND"
  | "SLOT_UNAVAILABLE"
  | "SLOT_TAKEN"
  | "DRAFT_EXPIRED"
  | "DRAFT_CLOSED"
  | "NO_SESSION"
  | "UNAUTHORIZED"
  | "CONFLICT"
  | "ASSISTANT_ERROR"
  | "RATE_LIMITED"
  | "INVALID_CREDENTIALS"
  | "EMAIL_TAKEN";

export type FieldIssue = { field: string; message: string };

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public status: number,
    public extra: {
      issues?: FieldIssue[];
      candidates?: string[];
      [key: string]: unknown;
    } = {},
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

export type DateParse =
  | { ok: true; date: string }
  | { ok: false; code: ErrorCode; message: string; candidates?: string[] };

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function niceDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

function checkRange(date: string): DateParse {
  if (date < today()) {
    return { ok: false, code: "DATE_OUT_OF_RANGE", message: `${niceDate(date)} is in the past.` };
  }
  if (date > lastBookableDate()) {
    return {
      ok: false,
      code: "DATE_OUT_OF_RANGE",
      message: `Rooms can only be booked ${BOOKING_HORIZON_DAYS} days ahead (up to ${niceDate(lastBookableDate())}).`,
    };
  }
  return { ok: true, date };
}

/**
 * Turns what the user typed into an ISO date. Anything that can be read in
 * more than one way (03/04/2026) is rejected instead of guessed.
 */
export function parseDateInput(raw: string): DateParse {
  const value = raw.trim().toLowerCase();
  if (!value) {
    return { ok: false, code: "INVALID_DATE", message: "Please enter a date." };
  }
  if (value === "today") return checkRange(today());
  if (value === "tomorrow") return checkRange(addDays(today(), 1));

  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(value)) {
    const [y, m, d] = value.split("-");
    const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    if (!isRealDate(iso)) {
      return { ok: false, code: "INVALID_DATE", message: `"${raw.trim()}" is not a real calendar date.` };
    }
    return checkRange(iso);
  }

  const slash = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const year = slash[3];
    const iso = (day: number, month: number) =>
      `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    // a/b could be day/month or month/day
    const asDayMonth = a <= 31 && b <= 12 && isRealDate(iso(a, b)) ? iso(a, b) : null;
    const asMonthDay = a <= 12 && b <= 31 && isRealDate(iso(b, a)) ? iso(b, a) : null;

    if (asDayMonth && asMonthDay && asDayMonth !== asMonthDay) {
      return {
        ok: false,
        code: "AMBIGUOUS_DATE",
        message: `"${raw.trim()}" could mean ${niceDate(asDayMonth)} or ${niceDate(asMonthDay)}. Please use YYYY-MM-DD.`,
        candidates: [asDayMonth, asMonthDay],
      };
    }
    const resolved = asDayMonth ?? asMonthDay;
    if (!resolved) {
      return { ok: false, code: "INVALID_DATE", message: `"${raw.trim()}" is not a real calendar date.` };
    }
    return checkRange(resolved);
  }

  return {
    ok: false,
    code: "INVALID_DATE",
    message: `Could not read "${raw.trim()}" as a date. Use YYYY-MM-DD, "today" or "tomorrow".`,
  };
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

// Numbers may arrive as strings (form fields, sloppy agents), so accept both.
const wholeNumber = (label: string, min: number, max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
    z
      .number({ error: `${label} must be a number.` })
      .int(`${label} must be a whole number.`)
      .min(min, `${label} must be at least ${min}.`)
      .max(max, `${label} must be at most ${max}.`),
  );

export const SearchInputSchema = z.object({
  date: z.string({ error: "Date is required." }),
  fromHour: wholeNumber("Start hour", 0, 23).optional(),
  capacity: wholeNumber("Capacity", 1, MAX_CAPACITY).optional(),
  equipment: z.array(z.enum(EQUIPMENT, { error: "Unknown equipment." })).optional(),
  layout: z.enum(LAYOUTS, { error: "Unknown layout." }).optional(),
  roomSlug: z.string().optional(),
});
export type SearchInput = z.input<typeof SearchInputSchema>;

export type SearchCriteria = {
  date: string;
  fromHour: number;
  capacity: number;
  equipment: string[];
  layout?: string;
  roomSlug?: string;
};

function issuesFrom(error: z.ZodError): FieldIssue[] {
  return error.issues.map((i) => ({
    field: i.path.join(".") || "request",
    message: i.message,
  }));
}

/** Validates + normalises a search request. Throws AppError on bad input. */
export function validateSearch(input: unknown): SearchCriteria {
  const parsed = SearchInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("INVALID_REQUEST", "The search request is not valid.", 400, {
      issues: issuesFrom(parsed.error),
    });
  }
  const data = parsed.data;
  const date = parseDateInput(data.date);
  if (!date.ok) {
    throw new AppError(date.code, date.message, 400, {
      issues: [{ field: "date", message: date.message }],
      candidates: date.candidates,
    });
  }
  return {
    date: date.date,
    // "after 6am" just means "from opening time"
    fromHour: Math.max(data.fromHour ?? OPEN_HOUR, OPEN_HOUR),
    capacity: data.capacity ?? 1,
    equipment: [...new Set(data.equipment ?? [])],
    layout: data.layout,
    roomSlug: data.roomSlug?.trim() || undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Slot ids                                                            */
/* ------------------------------------------------------------------ */

const SLOT_ID_RE = /^([a-z0-9-]+)_(\d{4}-\d{2}-\d{2})_(\d{2})$/;

export function makeSlotId(roomSlug: string, date: string, hour: number) {
  return `${roomSlug}_${date}_${String(hour).padStart(2, "0")}`;
}

export function parseSlotId(slotId: string): { roomSlug: string; date: string; hour: number } {
  const m = SLOT_ID_RE.exec(slotId.trim());
  if (!m || !isRealDate(m[2])) {
    throw new AppError("INVALID_REQUEST", `"${slotId}" is not a valid slot id.`, 400, {
      issues: [{ field: "slotId", message: "Slot ids look like studio-a_2026-01-15_15." }],
    });
  }
  const hour = Number(m[3]);
  if (hour < OPEN_HOUR || hour >= CLOSE_HOUR) {
    throw new AppError("INVALID_REQUEST", `Slot ${slotId} is outside opening hours.`, 400, {
      issues: [{ field: "slotId", message: `Slots run from ${OPEN_HOUR}:00 to ${CLOSE_HOUR}:00.` }],
    });
  }
  return { roomSlug: m[1], date: m[2], hour };
}

/* ------------------------------------------------------------------ */
/* Draft / confirm / blocks                                            */
/* ------------------------------------------------------------------ */

export const DraftInputSchema = z.object({
  slotId: z.string({ error: "slotId is required." }).min(1, "slotId is required."),
  criteria: z.unknown().optional(),
});

export const ConfirmInputSchema = z.object({
  name: z
    .string({ error: "Please enter your name." })
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(60, "Name must be 60 characters or fewer."),
});

export const BlockInputSchema = z.object({
  roomSlug: z.string().min(1, "Choose a room or 'all'."),
  date: z.string(),
  startHour: wholeNumber("Start hour", 0, 23),
  endHour: wholeNumber("End hour", 1, 24),
  reason: z.string().trim().min(3, "Give a short reason (3+ characters).").max(120),
});

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

const emailField = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address."));

export const RegisterSchema = z.object({
  name: z
    .string({ error: "Please enter your name." })
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(60, "Name must be 60 characters or fewer."),
  email: emailField,
  password: z
    .string({ error: "Choose a password." })
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
});

export const LoginSchema = z.object({
  email: emailField,
  password: z.string({ error: "Enter your password." }).min(1, "Enter your password.").max(128),
});

export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new AppError("INVALID_REQUEST", "The request is not valid.", 400, {
      issues: issuesFrom(parsed.error),
    });
  }
  return parsed.data;
}
