import { and, eq } from "drizzle-orm";
import { getDb, schema } from "../db";
import { formatHour, prettyDate } from "../time";
import { searchSlotsByCriteria } from "../services/slots";
import type { SearchResult } from "../services/types";
import { AppError, validateSearch, type SearchCriteria } from "../validation";
import { mergeExtraction } from "./merge";
import { extractWithModel, modelIsConfigured } from "./model";
import { extractWithRules } from "./rules";
import type { CollectedFields, Extraction, UnresolvedField } from "./schema";

export type AssistantReply = {
  conversationId: string;
  via: "model" | "rules";
  status: "needs_info" | "results";
  reply: string;
  collected: CollectedFields;
  unresolved: UnresolvedField[];
  search?: SearchResult;
};

function mode(): "auto" | "rules" | "model" {
  const m = process.env.ASSISTANT_MODE;
  return m === "rules" || m === "model" ? m : "auto";
}

async function extract(
  message: string,
  known: CollectedFields,
  pending: string[],
): Promise<{ extraction: Extraction; via: "model" | "rules" }> {
  const wanted = mode();
  if (wanted === "rules" || (wanted === "auto" && !modelIsConfigured())) {
    return { extraction: extractWithRules(message, pending), via: "rules" };
  }
  try {
    return { extraction: await extractWithModel(message, known, pending), via: "model" };
  } catch (err) {
    console.error("Assistant model call failed:", (err as Error).message);
    if (wanted === "model") {
      throw new AppError("ASSISTANT_ERROR", "The assistant could not reach the language model.", 502);
    }
    // auto mode: don't leave the user stuck, use the simple parser
    return { extraction: extractWithRules(message, pending), via: "rules" };
  }
}

/* ---------- wording ---------- */

function describe(c: CollectedFields) {
  const parts: string[] = [];
  if (c.capacity !== undefined) parts.push(`for ${c.capacity} ${c.capacity === 1 ? "person" : "people"}`);
  if (c.date) parts.push(`on ${prettyDate(c.date)}`);
  if (c.fromHour !== undefined) parts.push(`from ${formatHour(c.fromHour)}`);
  return parts.join(" ");
}

function questionFor(u: UnresolvedField): string {
  if (u.field === "date") {
    if (u.reason === "ambiguous") return `${u.detail ?? "I can't tell which day you mean."} Which exact day do you want?`;
    if (u.reason === "invalid") return `${u.detail ?? "I can't use that date."} Which day should I look at instead?`;
    return "Which day do you need the room?";
  }
  if (u.field === "time") return "What's the earliest time you could start?";
  if (u.reason === "invalid") return `${u.detail ?? "I can't use that number."} How many people will there be?`;
  return "How many people will be using it?";
}

function buildReply(collected: CollectedFields, unresolved: UnresolvedField[], search?: SearchResult) {
  const known = describe(collected);
  if (unresolved.length > 0) {
    const lead = known ? `Okay, I have it ${known}. ` : "Happy to help find a room. ";
    // ask about everything missing in one go, it saves a turn
    return lead + unresolved.map(questionFor).join(" ");
  }
  if (!search || search.total === 0) {
    return `I looked ${known} and there is nothing free. ${search?.hint ?? ""}`.trim();
  }
  const n = search.total;
  return `I found ${n} free slot${n === 1 ? "" : "s"} ${known}. The best fits are listed below, pick one to start a draft.`;
}

/* ---------- main entry ---------- */

export async function handleAssistantMessage(
  sessionId: string,
  input: { message: string; conversationId?: string },
): Promise<AssistantReply> {
  const db = getDb();

  let conv:
    | { id: string; collected: CollectedFields; unresolved: UnresolvedField[]; turns: number }
    | undefined;

  if (input.conversationId) {
    const uuidish = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (uuidish.test(input.conversationId)) {
      const [row] = await db
        .select()
        .from(schema.conversations)
        .where(
          and(
            eq(schema.conversations.id, input.conversationId),
            eq(schema.conversations.sessionId, sessionId),
          ),
        );
      if (row) {
        conv = {
          id: row.id,
          collected: row.collected as CollectedFields,
          unresolved: row.unresolved as UnresolvedField[],
          turns: row.turns,
        };
      }
    }
  }

  const previous = conv?.collected ?? {};
  const pendingFields = (conv?.unresolved ?? []).map((u) => u.field);

  const { extraction, via } = await extract(input.message, previous, pendingFields);
  const { collected, unresolved } = mergeExtraction(previous, extraction);

  let search: SearchResult | undefined;
  if (unresolved.length === 0) {
    const criteria: SearchCriteria = validateSearch({
      date: collected.date,
      fromHour: collected.fromHour,
      capacity: collected.capacity,
      equipment: collected.equipment,
      layout: collected.layout,
    });
    search = await searchSlotsByCriteria(criteria);
  }

  const turns = (conv?.turns ?? 0) + 1;
  let id = conv?.id;
  if (id) {
    await db
      .update(schema.conversations)
      .set({ collected, unresolved, turns, updatedAt: new Date() })
      .where(eq(schema.conversations.id, id));
  } else {
    const [created] = await db
      .insert(schema.conversations)
      .values({ sessionId, collected, unresolved, turns })
      .returning({ id: schema.conversations.id });
    id = created.id;
  }

  return {
    conversationId: id,
    via,
    status: unresolved.length === 0 ? "results" : "needs_info",
    reply: buildReply(collected, unresolved, search),
    collected,
    unresolved,
    search,
  };
}
