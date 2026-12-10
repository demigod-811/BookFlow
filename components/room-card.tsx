import { MapPin, Users } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import type { Room } from "@/lib/db/schema";
import { equipmentLabel, layoutLabel } from "@/lib/format";

export function RoomCard({ room }: { room: Room }) {
  return (
    <Card className="flex flex-col">
      <CardBody className="flex flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">
            <Link href={`/rooms/${room.slug}`} className="hover:underline">
              {room.name}
            </Link>
          </h2>
          <Badge tone="indigo">{layoutLabel(room.layout)}</Badge>
        </div>
        <p className="mt-1 flex items-center gap-3 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Users size={14} aria-hidden /> up to {room.capacity}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin size={14} aria-hidden /> {room.location}
          </span>
        </p>
        <p className="mt-3 flex-1 text-sm text-slate-600">{room.description}</p>
        {room.equipment.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-1">
            {room.equipment.map((e) => (
              <Badge key={e}>{equipmentLabel(e)}</Badge>
            ))}
          </p>
        )}
        <Link
          href={`/rooms/${room.slug}`}
          className="mt-4 inline-flex h-9 items-center justify-center rounded-md border border-slate-300 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          View availability
        </Link>
      </CardBody>
    </Card>
  );
}
