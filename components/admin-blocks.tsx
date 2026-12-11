"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/client/api";
import { CLOSE_HOUR, OPEN_HOUR } from "@/lib/config";
import type { BlockView } from "@/lib/services/blocks";
import { formatHour, prettyDate } from "@/lib/time";

export function AdminLogin() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await api("/api/admin/login", { body: { passcode } });
    if (res.ok) router.refresh();
    else setError(res.error.message);
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-3">
      <div>
        <Label htmlFor="passcode">Admin passcode</Label>
        <Input id="passcode" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoComplete="current-password" />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <Button type="submit">Sign in</Button>
    </form>
  );
}

export function LogoutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={async () => {
        await api("/api/admin/login", { method: "DELETE" });
        router.refresh();
      }}
    >
      Sign out
    </Button>
  );
}

type RoomOption = { slug: string; name: string };
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function BlockForm({ rooms }: { rooms: RoomOption[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setError(null);
    const res = await api("/api/admin/blocks", {
      body: {
        roomSlug: data.get("roomSlug"),
        date: data.get("date"),
        startHour: data.get("startHour"),
        endHour: data.get("endHour"),
        reason: data.get("reason"),
      },
    });
    setSaving(false);
    if (res.ok) {
      form.reset();
      router.refresh();
    } else {
      setError(res.error.message);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" aria-label="Block out a time">
      <div>
        <Label htmlFor="b-room">Room</Label>
        <Select id="b-room" name="roomSlug" defaultValue="all">
          <option value="all">All rooms</option>
          {rooms.map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="b-date">Date</Label>
        <Input id="b-date" name="date" placeholder="YYYY-MM-DD" autoComplete="off" />
      </div>
      <div>
        <Label htmlFor="b-start">From</Label>
        <Select id="b-start" name="startHour" defaultValue={OPEN_HOUR}>
          {HOURS.slice(OPEN_HOUR, CLOSE_HOUR).map((h) => (
            <option key={h} value={h}>
              {formatHour(h)}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="b-end">Until</Label>
        <Select id="b-end" name="endHour" defaultValue={CLOSE_HOUR}>
          {HOURS.slice(OPEN_HOUR + 1, CLOSE_HOUR + 1).map((h) => (
            <option key={h} value={h}>
              {formatHour(h)}
            </option>
          ))}
        </Select>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="b-reason">Reason</Label>
        <Input id="b-reason" name="reason" placeholder="e.g. Maintenance, exam hall" maxLength={120} autoComplete="off" />
      </div>
      <div className="sm:col-span-2">
        {error && (
          <p role="alert" className="mb-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Block this time"}
        </Button>
      </div>
    </form>
  );
}

export function BlockList({ blocks }: { blocks: BlockView[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function remove(id: string) {
    const res = await api(`/api/admin/blocks/${id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
    else setError(res.error.message);
  }

  if (blocks.length === 0) return <p className="text-sm text-slate-500">No upcoming blocked times.</p>;

  return (
    <div>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
        {blocks.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p className="font-medium text-slate-900">
                {b.roomName} · {prettyDate(b.date)}, {formatHour(b.startHour)} – {formatHour(b.endHour)}
              </p>
              <p className="text-slate-500">{b.reason}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => remove(b.id)} aria-label={`Remove block: ${b.roomName} ${prettyDate(b.date)}`}>
              <Trash2 size={14} aria-hidden /> Remove
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
