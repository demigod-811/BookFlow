import { describe, expect, it } from "vitest";
import { hashPassword, hashToken, newSessionToken, verifyPassword } from "@/lib/auth";
import { LoginSchema, RegisterSchema } from "@/lib/validation";
import { safeNext } from "@/lib/safe-redirect";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("correct-horse-9");
    expect(await verifyPassword("correct-horse-9", stored)).toBe(true);
    expect(await verifyPassword("correct-horse-8", stored)).toBe(false);
  });

  it("never stores the password and salts every hash", async () => {
    const a = await hashPassword("same-password");
    const b = await hashPassword("same-password");
    expect(a).not.toContain("same-password");
    expect(a).not.toEqual(b);
    expect(a.startsWith("scrypt$")).toBe(true);
  });

  it("rejects malformed stored values instead of throwing", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "md5$abc$def")).toBe(false);
  });
});

describe("session tokens", () => {
  it("are random and only their hash is meant to be stored", () => {
    const t1 = newSessionToken();
    const t2 = newSessionToken();
    expect(t1).not.toEqual(t2);
    expect(t1.length).toBeGreaterThanOrEqual(40);
    expect(hashToken(t1)).toHaveLength(64);
    expect(hashToken(t1)).not.toContain(t1);
    expect(hashToken(t1)).toEqual(hashToken(t1));
  });
});

describe("register / login validation", () => {
  it("normalises the email and trims the name", () => {
    const r = RegisterSchema.parse({ name: "  Asha Verma ", email: "  Asha@Example.COM ", password: "longenough1" });
    expect(r).toEqual({ name: "Asha Verma", email: "asha@example.com", password: "longenough1" });
  });

  it("rejects short passwords, bad emails and tiny names with readable messages", () => {
    const result = RegisterSchema.safeParse({ name: "A", email: "nope", password: "short" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => i.message)).toEqual([
        "Name must be at least 2 characters.",
        "Enter a valid email address.",
        "Password must be at least 8 characters.",
      ]);
    }
  });

  it("login only needs an email and a password", () => {
    expect(LoginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(LoginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});

describe("safeNext", () => {
  it("keeps local paths and refuses everything else", () => {
    expect(safeNext("/reservations")).toBe("/reservations");
    expect(safeNext("/rooms?capacity=4")).toBe("/rooms?capacity=4");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext(undefined)).toBe("/");
  });
});
