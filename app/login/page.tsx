import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Card, CardBody } from "@/components/ui/card";
import { safeNext } from "@/lib/safe-redirect";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold text-slate-900">Sign in</h1>
      <p className="mt-1 mb-5 text-sm text-slate-600">Welcome back. Your bookings will be here on any device.</p>
      <Card>
        <CardBody className="p-6">
          <AuthForm mode="login" next={next} />
        </CardBody>
      </Card>
    </div>
  );
}
