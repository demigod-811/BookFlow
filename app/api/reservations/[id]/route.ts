import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { cancelReservation } from "@/lib/services/reservations";

export const dynamic = "force-dynamic";

export const DELETE = route<{ id: string }>(async (_req, session, { id }) => {
  await cancelReservation(session.id, id);
  return NextResponse.json({ ok: true });
});
