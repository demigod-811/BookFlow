import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { claimGuestData, createAuthSession, registerUser } from "@/lib/services/account";
import { ownerIdFor, setAuthCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export const POST = route(async (req, session) => {
  rateLimit(`register:${session.guestId}`, 10, 60 * 60_000);
  const user = await registerUser(await readJson(req));
  // anything done as a guest before signing up now belongs to the new account
  await claimGuestData(session.guestId, ownerIdFor(user.id));
  const token = await createAuthSession(user.id);
  return setAuthCookie(NextResponse.json({ user }, { status: 201 }), token);
});
