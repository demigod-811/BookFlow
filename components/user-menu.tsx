"use client";

import { UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client/api";

export function UserMenu({ user }: { user: { name: string; email: string } | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Link href="/login" className="rounded-md px-3 py-2 text-slate-700 hover:bg-slate-100">
          Sign in
        </Link>
        <Link
          href="/register"
          className="rounded-md bg-indigo-600 px-3 py-2 font-medium text-white hover:bg-indigo-700"
        >
          Create account
        </Link>
      </div>
    );
  }

  async function signOut() {
    setBusy(true);
    await api("/api/auth/logout", { method: "POST", body: {} });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2 text-sm" data-testid="user-menu">
      <span className="inline-flex items-center gap-1.5 text-slate-700" title={user.email}>
        <UserRound size={16} aria-hidden />
        <span data-testid="user-name">{user.name}</span>
      </span>
      <Button variant="outline" size="sm" onClick={signOut} disabled={busy}>
        {busy ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
