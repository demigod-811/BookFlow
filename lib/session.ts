import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { cache } from "react";
import { ADMIN_COOKIE, AUTH_COOKIE, AUTH_SESSION_DAYS, SESSION_COOKIE } from "./config";
import { findUserByToken, type SessionUser } from "./services/account";

// Two kinds of visitor:
//  - guests get a random id in a cookie, which is enough to keep their drafts
//    and reservations apart from everyone else's
//  - signed-in users get a login cookie. Their "owner id" is u_<user id>, so the
//    same account sees the same bookings on every device.
// Every service just receives that owner id.

const baseCookie = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
};
const guestCookieOptions = { ...baseCookie, maxAge: 60 * 60 * 24 * 365 };

export const ownerIdFor = (userId: string) => `u_${userId}`;

/* ---------------- server components ---------------- */

/** The signed-in user for this request, or null for guests. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  return token ? findUserByToken(token) : null;
});

/** Owner id for server components: the account if signed in, else the guest id (or null if none yet). */
export async function getSessionId(): Promise<string | null> {
  const user = await getCurrentUser();
  if (user) return ownerIdFor(user.id);
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function isAdmin(): Promise<boolean> {
  const value = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!value && value === adminToken();
}

// The cookie holds an HMAC of a fixed string keyed with the passcode, so the
// passcode itself never leaves the server.
export function adminToken(): string {
  const passcode = process.env.ADMIN_PASSCODE || "change-me";
  return createHmac("sha256", passcode).update("bookflow-admin").digest("hex");
}

/* ---------------- route handlers ---------------- */

export type RequestSession = {
  id: string; // owner id: use this for drafts / reservations
  guestId: string; // the browser's guest id (kept so guest data can be claimed on sign in)
  isNew: boolean;
  user: SessionUser | null;
};

export async function sessionFromRequest(req: NextRequest): Promise<RequestSession> {
  const existing = req.cookies.get(SESSION_COOKIE)?.value;
  const guestId = existing ?? crypto.randomUUID();
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  const user = token ? await findUserByToken(token) : null;
  return { id: user ? ownerIdFor(user.id) : guestId, guestId, isNew: !existing, user };
}

export function attachSession(res: NextResponse, session: RequestSession) {
  if (session.isNew) res.cookies.set(SESSION_COOKIE, session.guestId, guestCookieOptions);
  return res;
}

export function setAuthCookie(res: NextResponse, token: string) {
  res.cookies.set(AUTH_COOKIE, token, { ...baseCookie, maxAge: 60 * 60 * 24 * AUTH_SESSION_DAYS });
  return res;
}

export function clearAuthCookie(res: NextResponse) {
  res.cookies.delete(AUTH_COOKIE);
  return res;
}

export function setAdminCookie(res: NextResponse) {
  res.cookies.set(ADMIN_COOKIE, adminToken(), { ...baseCookie, maxAge: 60 * 60 * 8 });
  return res;
}

export function clearAdminCookie(res: NextResponse) {
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
