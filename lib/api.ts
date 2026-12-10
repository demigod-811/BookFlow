import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE } from "./config";
import { adminToken, attachSession, sessionFromRequest, type RequestSession } from "./session";
import { AppError } from "./validation";

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, ...err.extra } },
      { status: err.status },
    );
  }
  console.error("Unhandled error in route:", err);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Something went wrong on our side. Please try again." } },
    { status: 500 },
  );
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError("INVALID_REQUEST", "The request body must be valid JSON.", 400);
  }
}

/**
 * Wraps a route handler: gives it the visitor's session, turns AppErrors into
 * JSON error responses and makes sure the session cookie gets set.
 */
export function route<P extends Record<string, string> = Record<string, never>>(
  handler: (req: NextRequest, session: RequestSession, params: P) => Promise<NextResponse>,
) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    let session: RequestSession;
    try {
      session = await sessionFromRequest(req);
    } catch (err) {
      return errorResponse(err);
    }
    try {
      const params = await ctx.params;
      return attachSession(await handler(req, session, params), session);
    } catch (err) {
      return attachSession(errorResponse(err), session);
    }
  };
}

export function requireAdmin(req: NextRequest) {
  if (req.cookies.get(ADMIN_COOKIE)?.value !== adminToken()) {
    throw new AppError("UNAUTHORIZED", "Admin passcode required.", 401);
  }
}
