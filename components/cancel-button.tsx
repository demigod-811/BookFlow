"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/client/api";

type Props = {
  id: string;
  roomName: string;
  // e.g. "Wed 9 Dec, 3:00 PM – 4:00 PM"
  when: string;
};

export function CancelButton({ id, roomName, when }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    const res = await api(`/api/reservations/${id}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) {
      setOpen(false);
      router.refresh();
    } else {
      setError(res.error.message);
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={`Cancel ${roomName} on ${when}`}>
        Cancel
      </Button>
      <ConfirmDialog
        open={open}
        title="Cancel this reservation?"
        description={
          <>
            <p className="font-medium text-slate-900">{roomName}</p>
            <p>{when}</p>
            <p className="mt-2">The slot will become available for other people straight away.</p>
          </>
        }
        confirmLabel="Yes, cancel reservation"
        cancelLabel="Keep reservation"
        danger
        busy={busy}
        error={error}
        onConfirm={cancel}
        onClose={() => {
          if (!busy) {
            setOpen(false);
            setError(null);
          }
        }}
      />
    </>
  );
}
