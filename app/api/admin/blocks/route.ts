import { NextResponse } from "next/server";
import { readJson, requireAdmin, route } from "@/lib/api";
import { createBlock, listBlocks } from "@/lib/services/blocks";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  requireAdmin(req);
  return NextResponse.json({ blocks: await listBlocks() });
});

export const POST = route(async (req) => {
  requireAdmin(req);
  const block = await createBlock(await readJson(req));
  return NextResponse.json({ block }, { status: 201 });
});
