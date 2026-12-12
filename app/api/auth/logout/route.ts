import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { AUTH_COOKIE } from "@/lib/config";
import { deleteAuthSession } from "@/lib/services/account";
import { clearAuthCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  if (token) await deleteAuthSession(token);
  return clearAuthCookie(NextResponse.json({ ok: true }));
});
