import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { createDraft } from "@/lib/services/drafts";
import { DraftInputSchema, parseBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = route(async (req, session) => {
  const body = parseBody(DraftInputSchema, await readJson(req));
  const draft = await createDraft(session.id, body);
  return NextResponse.json({ draft, reviewUrl: `/book/${draft.id}` }, { status: 201 });
});
