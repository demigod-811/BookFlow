import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { handleAssistantMessage } from "@/lib/assistant/converse";
import { rateLimit } from "@/lib/rate-limit";
import { parseBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

const BodySchema = z.object({
  message: z.string({ error: "Say what you are looking for." }).trim().min(1, "Say what you are looking for.").max(500, "Keep it under 500 characters."),
  conversationId: z.string().optional(),
});

export const POST = route(async (req, session) => {
  // every message can cost a model call, so keep one visitor from hammering it
  rateLimit(`assistant:${session.id}`, 20, 5 * 60_000);
  const body = parseBody(BodySchema, await readJson(req));
  return NextResponse.json(await handleAssistantMessage(session.id, body));
});
