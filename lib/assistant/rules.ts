import { BOOKING_HORIZON_DAYS, EQUIPMENT, LAYOUTS } from "../config";
import { addDays, isRealDate, today, weekdayName } from "../time";
import { parseDateInput } from "../validation";
import { emptyExtraction, type Extraction } from "./schema";

// A small rule based parser. It is the fallback when there is no model key
// (or the model call fails) and what the e2e tests use, so they don't depend on
// an LLM giving the same answer twice.

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
};
const NUMBER_WORD_RE = Object.keys(NUMBER_WORDS).join("|");

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

function parseCapacity(text: string, onlyNumberPending: boolean): number | null {
  const unit = "(?:people|persons|person|ppl|students|of us|guys|pax|members|attendees|seats)";
  const digits = new RegExp(`\\b(\\d{1,3})\\s*${unit}\\b`).exec(text);
  if (digits) return Number(digits[1]);
  const words = new RegExp(`\\b(${NUMBER_WORD_RE})\\s*${unit}\\b`).exec(text);
  if (words) return NUMBER_WORDS[words[1]];
  const forN = /\b(?:for|party of|group of|team of|we are|we're|capacity)\s+(\d{1,3})\b(?!\s*(?::|am|pm|\/|-|st|nd|rd|th))/.exec(text);
  if (forN) return Number(forN[1]);
  const forWord = new RegExp(`\\b(?:for|party of|group of|team of|we are|we're)\\s+(${NUMBER_WORD_RE})\\b`).exec(text);
  if (forWord) return NUMBER_WORDS[forWord[1]];
  if (onlyNumberPending) {
    const bare = /^\s*(\d{1,3})\s*[.!]?\s*$/.exec(text);
    if (bare) return Number(bare[1]);
    const bareWord = new RegExp(`^\\s*(${NUMBER_WORD_RE})\\s*[.!]?\\s*$`).exec(text);
    if (bareWord) return NUMBER_WORDS[bareWord[1]];
  }
  return null;
}

function to24h(hour: number, meridiem: string | undefined): number {
  if (meridiem === "pm") return hour === 12 ? 12 : hour + 12;
  if (meridiem === "am") return hour === 12 ? 0 : hour;
  // no am/pm given: rooms open 8-8, so 1-7 can only mean the afternoon
  if (hour >= 1 && hour <= 7) return hour + 12;
  return hour;
}

function parseTime(text: string, onlyTimePending: boolean): { fromHour: number | null; anyTime: boolean } {
  if (/\b(any ?time|whenever|all day|no preference)\b/.test(text)) return { fromHour: null, anyTime: true };

  const explicit = /\b(?:after|from|at|starting|start|around|post|from)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/.exec(text);
  if (explicit) {
    const h = Number(explicit[1]);
    if (h >= 0 && h <= 24) return { fromHour: Math.min(to24h(h, explicit[3]), 23), anyTime: false };
  }
  const withMeridiem = /\b(\d{1,2})(?::\d{2})?\s*(am|pm)\b/.exec(text);
  if (withMeridiem) {
    return { fromHour: Math.min(to24h(Number(withMeridiem[1]), withMeridiem[2]), 23), anyTime: false };
  }
  const clock = /\b(\d{1,2}):(\d{2})\b/.exec(text);
  if (clock && Number(clock[1]) <= 23) return { fromHour: to24h(Number(clock[1]), undefined), anyTime: false };
  if (onlyTimePending) {
    const bare = /^\s*(\d{1,2})\s*[.!]?\s*$/.exec(text);
    if (bare && Number(bare[1]) <= 23) return { fromHour: to24h(Number(bare[1]), undefined), anyTime: false };
  }
  if (/\bmorning\b/.test(text)) return { fromHour: 8, anyTime: false };
  if (/\bafternoon\b/.test(text)) return { fromHour: 12, anyTime: false };
  if (/\bevening\b/.test(text)) return { fromHour: 17, anyTime: false };
  return { fromHour: null, anyTime: false };
}

function parseDate(text: string): { date: string | null; problem: string | null } {
  const t = today();

  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text);
  if (iso) return { date: isRealDate(iso[1]) ? iso[1] : null, problem: isRealDate(iso[1]) ? null : `${iso[1]} is not a real date.` };

  const slash = /\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\b/.exec(text);
  if (slash) {
    const parsed = parseDateInput(slash[1]);
    if (parsed.ok) return { date: parsed.date, problem: null };
    if (parsed.code === "AMBIGUOUS_DATE") return { date: null, problem: parsed.message };
    return { date: slash[1], problem: null }; // let the merge step report out-of-range
  }

  if (/\bday after tomorrow\b/.test(text)) return { date: addDays(t, 2), problem: null };
  if (/\btomorrow\b/.test(text)) return { date: addDays(t, 1), problem: null };
  if (/\b(today|tonight)\b/.test(text)) return { date: t, problem: null };

  if (/\b(next week|this week|weekend|sometime|soon|later)\b/.test(text)) {
    return { date: null, problem: "That could be several different days." };
  }

  // "friday", "on monday": next occurrence after today
  for (let i = 0; i < WEEKDAYS.length; i++) {
    if (new RegExp(`\\b${WEEKDAYS[i]}\\b`).test(text)) {
      for (let n = 1; n <= 7; n++) {
        const candidate = addDays(t, n);
        if (weekdayName(candidate).toLowerCase() === WEEKDAYS[i]) return { date: candidate, problem: null };
      }
    }
  }

  // "12 dec", "dec 12th", "12th december"
  const monthRe = MONTHS.map((m) => m.slice(0, 3)).join("|");
  const dayMonth = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${monthRe})[a-z]*\\b`).exec(text);
  const monthDay = new RegExp(`\\b(${monthRe})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`).exec(text);
  const match = dayMonth
    ? { day: Number(dayMonth[1]), month: MONTHS.findIndex((m) => m.startsWith(dayMonth[2])) + 1 }
    : monthDay
      ? { day: Number(monthDay[2]), month: MONTHS.findIndex((m) => m.startsWith(monthDay[1])) + 1 }
      : null;
  if (match) {
    const year = Number(t.slice(0, 4));
    for (const y of [year, year + 1]) {
      const iso2 = `${y}-${String(match.month).padStart(2, "0")}-${String(match.day).padStart(2, "0")}`;
      if (isRealDate(iso2) && iso2 >= t) return { date: iso2, problem: null };
    }
    return { date: null, problem: `${match.day}/${match.month} is not a real date.` };
  }

  // "the 5th": only one date in the booking window can have that day number
  const ordinal = /\b(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/.exec(text);
  if (ordinal) {
    const day = Number(ordinal[1]);
    for (let n = 0; n < BOOKING_HORIZON_DAYS; n++) {
      const candidate = addDays(t, n);
      if (Number(candidate.slice(8)) === day) return { date: candidate, problem: null };
    }
    return { date: null, problem: `The ${day}th is outside the next ${BOOKING_HORIZON_DAYS} days we take bookings for.` };
  }

  return { date: null, problem: null };
}

export function extractWithRules(message: string, pending: string[] = []): Extraction {
  const text = message.toLowerCase();
  // a bare "4" only makes sense as an answer when exactly one of capacity/time is outstanding
  const capacityIsTheQuestion = pending.includes("capacity") && !pending.includes("time");
  const timeIsTheQuestion = pending.includes("time") && !pending.includes("capacity");

  const { date, problem } = parseDate(text);
  const { fromHour, anyTime } = parseTime(text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " "), timeIsTheQuestion);
  const capacity = parseCapacity(text, capacityIsTheQuestion);

  const equipment = EQUIPMENT.filter((e) => {
    const words: Record<string, RegExp> = {
      projector: /\bprojector\b/,
      whiteboard: /\bwhite ?board\b/,
      "video-call": /\b(video[- ]?call|video[- ]?conferenc\w*|zoom|teams call)\b/,
      "sound-system": /\b(sound system|speakers?|mics?|microphones?)\b/,
      "standing-desks": /\bstanding desks?\b/,
      "step-free": /\b(step[- ]free|wheelchair|accessible)\b/,
    };
    return words[e].test(text);
  });
  const layout = LAYOUTS.find((l) => new RegExp(`\\b${l.replace("-", "[- ]")}\\b`).test(text)) ?? null;

  return {
    ...emptyExtraction,
    date,
    dateProblem: problem,
    fromHour,
    anyTime,
    capacity,
    equipment,
    layout,
  };
}
