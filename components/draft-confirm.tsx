"use client";

import { CalendarClock, MapPin, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SlotList } from "@/components/slot-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { api, type ApiError } from "@/lib/client/api";
import { criteriaChips, equipmentLabel, layoutLabel } from "@/lib/format";
import type { DraftView, Slot } from "@/lib/services/types";
import { formatRange, prettyDate } from "@/lib/time";
import type { SearchCriteria } from "@/lib/validation";

type Conflict = { message: string; code: string; criteria: SearchCriteria; freshSlots: Slot[] };

const NAME_KEY = "bookflow:name";

export function DraftConfirm({ draft, defaultName }: { draft: DraftView; defaultName?: string }) {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [minutesLeft, setMinutesLeft] = useState<number | null>(null);

  // signed-in users get their account name, guests get the name they used last time
  // (uncontrolled input, so no state needed)
  useEffect(() => {
    if (nameRef.current && !nameRef.current.value) {
      nameRef.current.value = defaultName ?? localStorage.getItem(NAME_KEY) ?? "";
    }
  }, [defaultName]);

  useEffect(() => {
    const tick = () => setMinutesLeft(Math.max(0, Math.ceil((new Date(draft.expiresAt).getTime() - Date.now()) / 60000)));
    tick();
    const id = setInterval(tick, 20_000);
    return () => clearInterval(id);
  }, [draft.expiresAt]);

  async function confirm() {
    const trimmed = (nameRef.current?.value ?? "").trim();
    if (trimmed.length < 2) {
      setNameError("Please enter your name (at least 2 characters).");
      return;
    }
    setNameError(null);
    setError(null);
    setSubmitting(true);
    const res = await api<{ reservationId: string }>(`/api/drafts/${draft.id}/confirm`, { body: { name: trimmed } });
    if (res.ok) {
      localStorage.setItem(NAME_KEY, trimmed);
      router.push(`/reservations?confirmed=${res.data.reservationId}`);
      return;
    }
    setSubmitting(false);
    handleFailure(res.error);
  }

  function handleFailure(err: ApiError) {
    if (err.freshSlots) {
      setConflict({
        message: err.message,
        code: err.code,
        criteria: err.criteria as SearchCriteria,
        freshSlots: err.freshSlots as Slot[],
      });
      return;
    }
    const nameIssue = err.issues?.find((i) => i.field === "name");
    if (nameIssue) setNameError(nameIssue.message);
    else setError(err.message);
  }

  const { slot } = draft;
  const closed = draft.status === "confirmed" || draft.status === "superseded";
  const expired = draft.status === "expired" || minutesLeft === 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Card>
        <CardHeader className="flex items-center justify-between">
          <h1 className="text-lg font-semibold text-slate-900">Review your booking</h1>
          <Badge tone={draft.status === "open" && !expired ? "amber" : "slate"} data-testid="draft-status">
            {draft.status === "open" && !expired ? "Draft – not booked yet" : expired ? "Expired" : draft.status}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-4">
          <div>
            <p className="text-xl font-semibold text-slate-900" data-testid="draft-room">
              {slot.roomName}
            </p>
            <p className="mt-1 flex items-center gap-2 text-slate-700">
              <CalendarClock size={16} aria-hidden />
              <span data-testid="draft-time">
                {prettyDate(slot.date)}, {formatRange(slot.startHour)}
              </span>
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
              <MapPin size={14} aria-hidden /> {slot.location}
              <span className="text-slate-300">·</span>
              <Users size={14} aria-hidden /> up to {slot.capacity} · {layoutLabel(slot.layout)}
            </p>
            {slot.equipment.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-1">
                {slot.equipment.map((e) => (
                  <Badge key={e}>{equipmentLabel(e)}</Badge>
                ))}
              </p>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Slot id: <code data-testid="draft-slot-id">{slot.slotId}</code>
            </p>
          </div>

          {draft.status === "confirmed" && (
            <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              This draft is already confirmed. <Link className="underline" href="/reservations">See your reservations</Link>.
            </p>
          )}
          {draft.status === "superseded" && (
            <p className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
              You started a newer draft, so this one was closed. <Link className="underline" href="/">Search again</Link>.
            </p>
          )}

          {!closed && !conflict && (
            <>
              <div>
                <Label htmlFor="booker-name">Name for the booking</Label>
                <Input
                  id="booker-name"
                  ref={nameRef}
                  maxLength={60}
                  autoComplete="name"
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? "booker-name-error" : undefined}
                  disabled={expired}
                />
                {nameError && (
                  <p id="booker-name-error" role="alert" className="mt-1 text-sm text-red-700">
                    {nameError}
                  </p>
                )}
              </div>

              {expired && (
                <p role="alert" className="text-sm text-red-700">
                  This draft expired. <Link className="underline" href="/">Search again</Link> to get a fresh one.
                </p>
              )}
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}

              <div className="flex items-center gap-4">
                <Button size="lg" onClick={confirm} disabled={submitting || expired} data-testid="confirm-booking">
                  {submitting ? "Booking…" : "Confirm booking"}
                </Button>
                {minutesLeft !== null && !expired && (
                  <span className="text-xs text-slate-500">Draft held for about {minutesLeft} more min</span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Nothing is saved until you press Confirm. The room is only yours after that.
              </p>
            </>
          )}
        </CardBody>
      </Card>

      {conflict && (
        <Card className="border-amber-300" data-testid="conflict-panel">
          <CardHeader>
            <h2 className="font-semibold text-amber-900" role="alert">
              {conflict.code === "SLOT_TAKEN" ? "That slot was taken" : "That slot is no longer available"}
            </h2>
            <p className="mt-1 text-sm text-slate-700">{conflict.message}</p>
          </CardHeader>
          <CardBody>
            <p className="mb-2 text-sm text-slate-600">
              Your original search is still applied:{" "}
              <span data-testid="conflict-criteria" className="font-medium">
                {criteriaChips(conflict.criteria).join(" · ")}
              </span>
            </p>
            {conflict.freshSlots.length > 0 ? (
              <>
                <p className="mb-2 text-sm font-medium text-slate-800" data-testid="fresh-count">
                  {conflict.freshSlots.length} other slot{conflict.freshSlots.length === 1 ? "" : "s"} still free:
                </p>
                <SlotList slots={conflict.freshSlots} criteria={conflict.criteria} limit={5} />
              </>
            ) : (
              <p className="text-sm text-slate-600">
                Nothing else matches right now. <Link className="underline" href="/">Try a different search</Link>.
              </p>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
