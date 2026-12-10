import { ArrowLeft, MapPin, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarGrid } from "@/components/calendar-grid";
import { Badge } from "@/components/ui/badge";
import { BOOKING_HORIZON_DAYS } from "@/lib/config";
import { equipmentLabel, layoutLabel } from "@/lib/format";
import { getRoomBySlug } from "@/lib/services/rooms";
import { getRoomCalendar } from "@/lib/services/slots";
import { addDays, today } from "@/lib/time";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ week?: string }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const room = await getRoomBySlug((await params).slug);
  return { title: room?.name ?? "Room" };
}

export default async function RoomPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const room = await getRoomBySlug(slug);
  if (!room) notFound();

  const week = (await searchParams).week === "2" ? 1 : 0;
  const start = addDays(today(), week * 7);
  const days = await getRoomCalendar(room, start, week === 0 ? 7 : BOOKING_HORIZON_DAYS - 7);

  return (
    <div>
      <Link href="/rooms" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:underline">
        <ArrowLeft size={14} aria-hidden /> All rooms
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{room.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Users size={14} aria-hidden /> up to {room.capacity}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={14} aria-hidden /> {room.location}
            </span>
            <Badge tone="indigo">{layoutLabel(room.layout)}</Badge>
          </p>
          <p className="mt-3 max-w-2xl text-slate-600">{room.description}</p>
          {room.equipment.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1">
              {room.equipment.map((e) => (
                <Badge key={e}>{equipmentLabel(e)}</Badge>
              ))}
            </p>
          )}
        </div>
        <nav aria-label="Calendar weeks" className="flex gap-2 text-sm">
          <Link
            href={`/rooms/${room.slug}`}
            aria-current={week === 0 ? "page" : undefined}
            className={"rounded-md border px-3 py-2 " + (week === 0 ? "border-indigo-600 bg-indigo-50 text-indigo-800" : "border-slate-300 bg-white")}
          >
            This week
          </Link>
          <Link
            href={`/rooms/${room.slug}?week=2`}
            aria-current={week === 1 ? "page" : undefined}
            className={"rounded-md border px-3 py-2 " + (week === 1 ? "border-indigo-600 bg-indigo-50 text-indigo-800" : "border-slate-300 bg-white")}
          >
            Next week
          </Link>
        </nav>
      </div>

      <div className="mt-6">
        <p className="mb-2 text-sm text-slate-600">Pick a free slot to start a draft. You confirm on the next screen.</p>
        <CalendarGrid days={days} roomName={room.name} />
      </div>
    </div>
  );
}
