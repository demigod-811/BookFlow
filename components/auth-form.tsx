"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api, type ApiError } from "@/lib/client/api";

type Props = { mode: "login" | "register"; next: string };

export function AuthForm({ mode, next }: Props) {
  const router = useRouter();
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const isRegister = mode === "register";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const res = await api(`/api/auth/${mode}`, {
      body: {
        name: data.get("name"),
        email: data.get("email"),
        password: data.get("password"),
      },
    });
    if (res.ok) {
      router.push(next);
      router.refresh();
      return;
    }
    setLoading(false);
    setError(res.error);
  }

  const fieldError = (field: string) => error?.issues?.find((i) => i.field === field)?.message;
  // errors that don't belong to one field (wrong password, rate limit, server trouble)
  const formError = error && !error.issues?.length ? error.message : null;

  const qs = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label={isRegister ? "Create an account" : "Sign in"}>
      {isRegister && (
        <div>
          <Label htmlFor="auth-name">Your name</Label>
          <Input
            id="auth-name"
            name="name"
            autoComplete="name"
            maxLength={60}
            aria-invalid={fieldError("name") ? true : undefined}
            aria-describedby={fieldError("name") ? "auth-name-error" : undefined}
          />
          {fieldError("name") && (
            <p id="auth-name-error" role="alert" className="mt-1 text-sm text-red-700">
              {fieldError("name")}
            </p>
          )}
        </div>
      )}

      <div>
        <Label htmlFor="auth-email">Email</Label>
        <Input
          id="auth-email"
          name="email"
          type="email"
          autoComplete="email"
          aria-invalid={fieldError("email") ? true : undefined}
          aria-describedby={fieldError("email") ? "auth-email-error" : undefined}
        />
        {fieldError("email") && (
          <p id="auth-email-error" role="alert" className="mt-1 text-sm text-red-700">
            {fieldError("email")}
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="auth-password">Password</Label>
        <Input
          id="auth-password"
          name="password"
          type="password"
          autoComplete={isRegister ? "new-password" : "current-password"}
          aria-invalid={fieldError("password") ? true : undefined}
          aria-describedby={"auth-password-help" + (fieldError("password") ? " auth-password-error" : "")}
        />
        {isRegister && (
          <p id="auth-password-help" className="mt-1 text-xs text-slate-500">
            At least 8 characters.
          </p>
        )}
        {fieldError("password") && (
          <p id="auth-password-error" role="alert" className="mt-1 text-sm text-red-700">
            {fieldError("password")}
          </p>
        )}
      </div>

      {formError && (
        <p role="alert" data-testid="auth-error" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {formError}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
      </Button>

      <p className="text-center text-sm text-slate-600">
        {isRegister ? (
          <>
            Already have an account?{" "}
            <Link href={`/login${qs}`} className="text-indigo-700 underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{" "}
            <Link href={`/register${qs}`} className="text-indigo-700 underline">
              Create an account
            </Link>
          </>
        )}
      </p>
      <p className="text-center text-xs text-slate-500">
        You can also <Link href="/" className="underline">keep using BookFlow as a guest</Link>. Guest bookings are
        added to your account when you sign in.
      </p>
    </form>
  );
}
