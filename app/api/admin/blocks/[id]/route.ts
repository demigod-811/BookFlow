import { NextResponse } from "next/server";
import { requireAdmin, route } from "@/lib/api";
import { deleteBlock } from "@/lib/services/blocks";

export const dynamic = "force-dynamic";

export const DELETE = route<{ id: string }>(async (req, _session, { id }) => {
  requireAdmin(req);
  await deleteBlock(id);
  return NextResponse.json({ ok: true });
});
