"use client";

import { Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client/api";
import { equipmentLabel, layoutLabel } from "@/lib/format";
import type { DraftView, Slot } from "@/lib/services/types";
import { formatRange, prettyDate } from "@/lib/time";
import type { SearchCriteria } from "@/lib/validation";

type Props = {
  slots: Slot[];
  // the search these slots came from, saved with the draft
  criteria?: SearchCriteria;
  showDate?: boolean;
  limit?: number;
  // called when a draft couldn't be created because the slot just went
  onUnavailable?: () => void;
};

export function SlotList({ slots, criteria, showDate = false, limit, onUnavailable }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const visible = limit && !showAll ? slots.slice(0, limit) : slots;

  async function startDraft(slotId: string) {
    setBusy(slotId);
    setError(null);
    const res = await api<{ draft: DraftView; reviewUrl: string }>("/api/drafts", {
      body: { slotId, criteria },
    });
    if (res.ok) {
      router.push(res.data.reviewUrl);
      return;
    }
    setBusy(null);
    setError(res.error.message);
    if (res.error.code === "SLOT_TAKEN" || res.error.code === "SLOT_UNAVAILABLE") onUnavailable?.();
  }

  return (
    <div>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white" data-testid="slot-list">
        {visible.map((slot) => (
          <li key={slot.slotId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-slot-id={slot.slotId}>
            <div className="min-w-[14rem] flex-1">
              <p className="text-sm font-semibold text-slate-900">
                {showDate && <span className="mr-2 font-normal text-slate-600">{prettyDate(slot.date)}</span>}
                {formatRange(slot.startHour)}
                <span className="mx-2 text-slate-300">·</span>
                {slot.roomName}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Users size={12} aria-hidden /> up to {slot.capacity}
                </span>
                <span>{layoutLabel(slot.layout)}</span>
                <span>{slot.location}</span>
                <code className="break-all rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-600" data-testid="slot-id">
                  {slot.slotId}
                </code>
              </p>
              {slot.equipment.length > 0 && (
                <p className="mt-1.5 flex flex-wrap gap-1">
                  {slot.equipment.map((e) => (
                    <Badge key={e}>{equipmentLabel(e)}</Badge>
                  ))}
                </p>
              )}
            </div>
            <Button
              size="sm"
              className="shrink-0"
              onClick={() => startDraft(slot.slotId)}
              disabled={busy !== null}
              aria-label={`Start a draft for ${slot.roomName}, ${prettyDate(slot.date)}, ${formatRange(slot.startHour)}`}
            >
              {busy === slot.slotId ? "Starting…" : "Draft this slot"}
            </Button>
          </li>
        ))}
      </ul>
      {limit && slots.length > limit && (
        <button
          type="button"
          className="mt-2 text-sm text-indigo-700 underline underline-offset-2"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? "Show fewer" : `Show all ${slots.length}`}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
