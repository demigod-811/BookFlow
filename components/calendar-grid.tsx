"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import type { CalendarDay } from "@/lib/services/slots";
import type { DraftView } from "@/lib/services/types";
import { formatHour, prettyDate } from "@/lib/time";

export function CalendarGrid({ days, roomName }: { days: CalendarDay[]; roomName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(slotId: string) {
    setBusy(slotId);
    setError(null);
    const res = await api<{ draft: DraftView; reviewUrl: string }>("/api/drafts", { body: { slotId } });
    if (res.ok) {
      router.push(res.data.reviewUrl);
    } else {
      setBusy(null);
      setError(res.error.message + " Refresh the page to see the latest availability.");
    }
  }

  const hours = days[0]?.cells.map((c) => c.hour) ?? [];

  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] border-collapse text-center text-xs" data-testid="calendar">
          <caption className="sr-only">Availability for {roomName}. Free slots are buttons that start a booking draft.</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 bg-white px-2 py-2 text-left font-medium text-slate-500">
                Time
              </th>
              {days.map((d) => (
                <th key={d.date} scope="col" className="px-1 py-2 font-medium text-slate-700">
                  {prettyDate(d.date)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hours.map((hour, row) => (
              <tr key={hour} className="border-t border-slate-100">
                <th scope="row" className="sticky left-0 bg-white px-2 py-1 text-left font-normal text-slate-500">
                  {formatHour(hour)}
                </th>
                {days.map((d) => {
                  const cell = d.cells[row];
                  const label = `${prettyDate(d.date)} ${formatHour(hour)}`;
                  return (
                    <td key={d.date} className="p-0.5">
                      {cell.state === "free" ? (
                        <button
                          type="button"
                          onClick={() => pick(cell.slotId)}
                          disabled={busy !== null}
                          aria-label={`${label}, free. Start a draft.`}
                          data-slot-id={cell.slotId}
                          className="h-8 w-full rounded bg-emerald-50 font-medium text-emerald-800 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                        >
                          {busy === cell.slotId ? "…" : "Free"}
                        </button>
                      ) : (
                        <span
                          aria-label={`${label}, ${cell.state === "blocked" ? "blocked: " + (cell.reason ?? "closed") : cell.state}`}
                          title={cell.reason}
                          className={cn(
                            "flex h-8 w-full items-center justify-center rounded",
                            cell.state === "booked" && "bg-slate-200 text-slate-600",
                            cell.state === "blocked" && "bg-amber-100 text-amber-800",
                            cell.state === "past" && "text-slate-300",
                          )}
                        >
                          {cell.state === "booked" ? "Booked" : cell.state === "blocked" ? "Blocked" : "–"}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
