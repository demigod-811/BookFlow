import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText, Output } from "ai";
import { BOOKING_HORIZON_DAYS, OPEN_HOUR, CLOSE_HOUR, VENUE_TIMEZONE } from "../config";
import { addDays, today, weekdayName } from "../time";
import { ExtractionSchema, type CollectedFields, type Extraction } from "./schema";

export function modelIsConfigured() {
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
}

function systemPrompt(known: CollectedFields, pending: string[]) {
  const t = today();
  return [
    "You extract room booking details from short chat messages for a campus room booking site.",
    `Today is ${weekdayName(t)} ${t} (timezone ${VENUE_TIMEZONE}). Rooms can be booked from today until ${addDays(t, BOOKING_HORIZON_DAYS - 1)}, between ${OPEN_HOUR}:00 and ${CLOSE_HOUR}:00.`,
    "Only fill in what the latest user message actually says. Use null for anything it does not mention - never guess and never repeat values from earlier turns.",
    "Dates: convert to YYYY-MM-DD. A bare weekday name means its next upcoming occurrence. If the date cannot be pinned to a single day (for example 'next week', 'this weekend', '03/04' that could be day/month or month/day), leave date null and describe the problem in dateProblem.",
    "Times: 'after 3 pm' means fromHour 15. If someone says a small hour such as 'after 3' without am/pm, assume the afternoon. Set anyTime only if they say any time / whenever.",
    "Capacity is the number of people. 'a room for four' means 4.",
    known && Object.keys(known).length
      ? `Already known from earlier in the conversation (for context only, do not repeat it): ${JSON.stringify(known)}.`
      : "",
    pending.length
      ? `The assistant just asked the user for: ${pending.join(", ")}. A short reply like "4" or "5pm" is most likely an answer to that.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function extractWithModel(
  message: string,
  known: CollectedFields,
  pending: string[],
): Promise<Extraction> {
  const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY });
  const { output } = await generateText({
    model: google(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"),
    output: Output.object({ schema: ExtractionSchema }),
    system: systemPrompt(known, pending),
    prompt: message,
    temperature: 0,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(15_000),
  });
  return output;
}
