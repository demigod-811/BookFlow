import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { searchSlots } from "@/lib/services/slots";

export const dynamic = "force-dynamic";

// Used by the search form, the assistant panel and the WebMCP tool.
export const POST = route(async (req) => {
  const result = await searchSlots(await readJson(req));
  return NextResponse.json(result);
});
