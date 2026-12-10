import type { Metadata } from "next";
import Link from "next/link";
import { RoomCard } from "@/components/room-card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { EQUIPMENT, EQUIPMENT_LABELS, LAYOUTS, LAYOUT_LABELS, MAX_CAPACITY } from "@/lib/config";
import { listRooms } from "@/lib/services/rooms";

export const metadata: Metadata = { title: "Rooms" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function RoomsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = first(sp.q)?.slice(0, 60) ?? "";
  const cap = Number(first(sp.capacity));
  const minCapacity = Number.isInteger(cap) && cap >= 1 && cap <= MAX_CAPACITY ? cap : undefined;
  const layoutParam = first(sp.layout);
  const layout = LAYOUTS.find((l) => l === layoutParam);
  const equipmentParam = sp.equipment === undefined ? [] : Array.isArray(sp.equipment) ? sp.equipment : [sp.equipment];
  const equipment = EQUIPMENT.filter((e) => equipmentParam.includes(e));

  const rooms = await listRooms({ q, minCapacity, layout, equipment });
  const filtered = Boolean(q || minCapacity || layout || equipment.length);

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Rooms</h1>
      <p className="mt-1 text-slate-600">Browse every bookable space and open its calendar.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-4">
        {/* A plain GET form: filters live in the URL and work without JavaScript. */}
        <form method="get" action="/rooms" className="space-y-4 lg:col-span-1" aria-label="Filter rooms">
          <div>
            <Label htmlFor="f-q">Search</Label>
            <Input id="f-q" name="q" defaultValue={q} placeholder="Name or building" />
          </div>
          <div>
            <Label htmlFor="f-cap">Minimum capacity</Label>
            <Input id="f-cap" name="capacity" type="number" min={1} max={MAX_CAPACITY} defaultValue={minCapacity ?? ""} />
          </div>
          <div>
            <Label htmlFor="f-layout">Room layout</Label>
            <Select id="f-layout" name="layout" defaultValue={layout ?? ""}>
              <option value="">Any</option>
              {LAYOUTS.map((l) => (
                <option key={l} value={l}>
                  {LAYOUT_LABELS[l]}
                </option>
              ))}
            </Select>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-slate-800">Equipment</legend>
            <div className="space-y-2">
              {EQUIPMENT.map((e) => (
                <label key={e} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    name="equipment"
                    value={e}
                    defaultChecked={equipment.includes(e)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  {EQUIPMENT_LABELS[e]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex items-center gap-3">
            <Button type="submit">Apply filters</Button>
            {filtered && (
              <Link href="/rooms" className="text-sm text-slate-600 underline underline-offset-2">
                Reset
              </Link>
            )}
          </div>
        </form>

        <section className="lg:col-span-3" aria-live="polite" aria-label="Matching rooms">
          <p className="mb-3 text-sm text-slate-500" data-testid="room-count">
            {rooms.length} room{rooms.length === 1 ? "" : "s"}
            {filtered ? " match your filters" : ""}
          </p>
          {rooms.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-slate-600">
              No room has all of that. Try removing a filter.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {rooms.map((r) => (
                <RoomCard key={r.id} room={r} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
