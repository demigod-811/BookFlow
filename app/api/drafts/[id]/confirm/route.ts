import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { confirmDraft } from "@/lib/services/reservations";

export const dynamic = "force-dynamic";

// The only endpoint that writes a reservation. The UI calls it from the Confirm button.
export const POST = route<{ id: string }>(async (req, session, { id }) => {
  const result = await confirmDraft(session.id, id, await readJson(req));
  return NextResponse.json(result, { status: result.alreadyConfirmed ? 200 : 201 });
});
