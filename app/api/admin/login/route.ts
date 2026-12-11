import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/api";
import { clearAdminCookie, setAdminCookie } from "@/lib/session";
import { AppError } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await readJson(req)) as { passcode?: string };
    const expected = process.env.ADMIN_PASSCODE || "change-me";
    if (!body.passcode || body.passcode !== expected) {
      throw new AppError("UNAUTHORIZED", "Wrong passcode.", 401);
    }
    return setAdminCookie(NextResponse.json({ ok: true }));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE() {
  return clearAdminCookie(NextResponse.json({ ok: true }));
}
