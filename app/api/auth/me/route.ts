import { NextResponse } from "next/server";
import { route } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, session) => {
  return NextResponse.json({ user: session.user });
});
