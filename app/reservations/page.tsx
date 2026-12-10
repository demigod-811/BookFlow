import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CancelButton } from "@/components/cancel-button";
import { Badge } from "@/components/ui/badge";
import { listReservations } from "@/lib/services/reservations";
import { getCurrentUser, getSessionId } from "@/lib/session";
import { formatRange, prettyDate } from "@/lib/time";

export const metadata: Metadata = { title: "My reservations" };
export const dynamic = "force-dynamic";

export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<{ confirmed?: string }>;
}) {
  const { confirmed } = await searchParams;
  const user = await getCurrentUser();
  const sessionId = await getSessionId();
  const reservations = sessionId ? await listReservations(sessionId) : [];

  const upcoming = reservations.filter((r) => r.status === "confirmed" && r.upcoming);
  const history = reservations.filter((r) => !(r.status === "confirmed" && r.upcoming));
  const justBooked = reservations.find((r) => r.id === confirmed && r.status === "confirmed");

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-slate-900">My reservations</h1>
      {user ? (
        <p className="mt-1 text-sm text-slate-500">
          Signed in as <strong>{user.name}</strong> ({user.email}). These reservations follow you to any device.
        </p>
      ) : (
        <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900" data-testid="guest-banner">
          You&apos;re using BookFlow as a guest, so these reservations only live in this browser.{" "}
          <Link href="/register?next=/reservations" className="font-medium underline">
            Create an account
          </Link>{" "}
          or{" "}
          <Link href="/login?next=/reservations" className="font-medium underline">
            sign in
          </Link>{" "}
          to keep them on every device. Anything you booked as a guest is added to your account.
        </div>
      )}

      {justBooked && (
        <div role="status" data-testid="booking-success" className="mt-5 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">You&apos;re booked.</p>
            <p className="text-sm">
              {justBooked.roomName}, {prettyDate(justBooked.date)}, {formatRange(justBooked.startHour)} · under the name {justBooked.bookerName}
            </p>
          </div>
        </div>
      )}

      <section className="mt-8" aria-labelledby="upcoming-h">
        <h2 id="upcoming-h" className="mb-3 text-lg font-semibold text-slate-900">
          Upcoming
        </h2>
        {upcoming.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-slate-500">
            Nothing booked yet. <Link href="/" className="text-indigo-700 underline">Find a slot</Link>.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white" data-testid="upcoming-list">
            {upcoming.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-reservation-id={r.id}>
                <div>
                  <p className="font-medium text-slate-900">
                    {r.roomName} · {prettyDate(r.date)}, {formatRange(r.startHour)}
                  </p>
                  <p className="text-sm text-slate-500">
                    {r.location} · booked for {r.bookerName}
                  </p>
                </div>
                <CancelButton id={r.id} roomName={r.roomName} when={`${prettyDate(r.date)}, ${formatRange(r.startHour)}`} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <section className="mt-8" aria-labelledby="history-h">
          <h2 id="history-h" className="mb-3 text-lg font-semibold text-slate-900">
            History
          </h2>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white" data-testid="history-list">
            {history.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium text-slate-800">
                    {r.roomName} · {prettyDate(r.date)}, {formatRange(r.startHour)}
                  </p>
                  <p className="text-sm text-slate-500">{r.location}</p>
                </div>
                <Badge tone={r.status === "cancelled" ? "red" : "slate"}>
                  {r.status === "cancelled" ? "Cancelled" : "Completed"}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
