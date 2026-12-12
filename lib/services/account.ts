import { and, eq, gt } from "drizzle-orm";
import { AUTH_SESSION_DAYS } from "../config";
import { getDb, schema } from "../db";
import { hashPassword, hashToken, newSessionToken, verifyPassword } from "../auth";
import { AppError, LoginSchema, RegisterSchema, parseBody } from "../validation";

export type SessionUser = { id: string; name: string; email: string };

// A real hash of a random password. Used when the email is unknown so a login
// attempt takes about as long either way and doesn't reveal which emails exist.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-password"));

const UNIQUE_VIOLATION = "23505";

export async function registerUser(body: unknown): Promise<SessionUser> {
  const { name, email, password } = parseBody(RegisterSchema, body);
  const db = getDb();

  const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  if (existing) throw emailTaken();

  try {
    const [user] = await db
      .insert(schema.users)
      .values({ name, email, passwordHash: await hashPassword(password) })
      .returning({ id: schema.users.id, name: schema.users.name, email: schema.users.email });
    return user;
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code;
    if (code === UNIQUE_VIOLATION) throw emailTaken(); // two sign-ups with the same email at once
    throw err;
  }
}

function emailTaken() {
  return new AppError("EMAIL_TAKEN", "An account with that email already exists. Try signing in instead.", 409, {
    issues: [{ field: "email", message: "This email is already registered." }],
  });
}

export async function loginUser(body: unknown): Promise<SessionUser> {
  const { email, password } = parseBody(LoginSchema, body);
  const [row] = await getDb().select().from(schema.users).where(eq(schema.users.email, email));

  const ok = await verifyPassword(password, row?.passwordHash ?? (await getDummyHash()));
  if (!row || !ok) {
    throw new AppError("INVALID_CREDENTIALS", "Incorrect email or password.", 401);
  }
  return { id: row.id, name: row.name, email: row.email };
}

export async function createAuthSession(userId: string): Promise<string> {
  const token = newSessionToken();
  await getDb()
    .insert(schema.userSessions)
    .values({
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + AUTH_SESSION_DAYS * 86_400_000),
    });
  return token;
}

export async function findUserByToken(token: string): Promise<SessionUser | null> {
  const [row] = await getDb()
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
    .from(schema.userSessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.userSessions.userId))
    .where(and(eq(schema.userSessions.tokenHash, hashToken(token)), gt(schema.userSessions.expiresAt, new Date())));
  return row ?? null;
}

export async function deleteAuthSession(token: string) {
  await getDb().delete(schema.userSessions).where(eq(schema.userSessions.tokenHash, hashToken(token)));
}

/**
 * Whatever a visitor did as a guest (drafts, bookings, chats) becomes theirs
 * when they sign in or sign up, so nothing is lost by creating an account.
 */
export async function claimGuestData(guestId: string, ownerId: string) {
  if (guestId === ownerId) return;
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.update(schema.reservations).set({ sessionId: ownerId }).where(eq(schema.reservations.sessionId, guestId));
    await tx.update(schema.drafts).set({ sessionId: ownerId }).where(eq(schema.drafts.sessionId, guestId));
    await tx.update(schema.conversations).set({ sessionId: ownerId }).where(eq(schema.conversations.sessionId, guestId));
  });
}
