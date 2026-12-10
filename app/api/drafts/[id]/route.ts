import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { getDraft } from "@/lib/services/drafts";

export const dynamic = "force-dynamic";

export const GET = route<{ id: string }>(async (_req, session, { id }) => {
  return NextResponse.json({ draft: await getDraft(session.id, id) });
});
