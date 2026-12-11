import type { Metadata } from "next";
import { AdminLogin, BlockForm, BlockList, LogoutButton } from "@/components/admin-blocks";
import { listBlocks } from "@/lib/services/blocks";
import { listRooms } from "@/lib/services/rooms";
import { isAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdmin())) {
    return (
      <div>
        <h1 className="mb-1 text-center text-2xl font-bold text-slate-900">Admin</h1>
        <p className="mb-6 text-center text-sm text-slate-500">Enter the passcode to manage blocked times.</p>
        <AdminLogin />
      </div>
    );
  }

  const [rooms, blocks] = await Promise.all([listRooms(), listBlocks()]);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Blocked times</h1>
        <LogoutButton />
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Blocked slots disappear from search and calendars. A block can&apos;t be added over a reservation that already exists.
      </p>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5" aria-labelledby="add-block-h">
        <h2 id="add-block-h" className="mb-4 text-lg font-semibold text-slate-900">
          Block out a time
        </h2>
        <BlockForm rooms={rooms.map((r) => ({ slug: r.slug, name: r.name }))} />
      </section>

      <section className="mt-8" aria-labelledby="upcoming-blocks-h">
        <h2 id="upcoming-blocks-h" className="mb-3 text-lg font-semibold text-slate-900">
          Upcoming blocks
        </h2>
        <BlockList blocks={blocks} />
      </section>
    </div>
  );
}
