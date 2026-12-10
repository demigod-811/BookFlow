import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { listReservations } from "@/lib/services/reservations";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, session) => {
  return NextResponse.json({ reservations: await listReservations(session.id) });
});
