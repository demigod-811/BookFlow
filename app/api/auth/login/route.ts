import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { claimGuestData, createAuthSession, loginUser } from "@/lib/services/account";
import { ownerIdFor, setAuthCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export const POST = route(async (req, session) => {
  // slows down password guessing from one browser
  rateLimit(`login:${session.guestId}`, 10, 10 * 60_000);
  const body = await readJson(req);
  const user = await loginUser(body);
  await claimGuestData(session.guestId, ownerIdFor(user.id));
  const token = await createAuthSession(user.id);
  return setAuthCookie(NextResponse.json({ user }), token);
});
