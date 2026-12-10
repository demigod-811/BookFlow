import type { Metadata } from "next";
import Link from "next/link";
import { DraftConfirm } from "@/components/draft-confirm";
import { getDraft } from "@/lib/services/drafts";
import { getCurrentUser, getSessionId } from "@/lib/session";
import { AppError } from "@/lib/validation";

export const metadata: Metadata = { title: "Review booking" };
export const dynamic = "force-dynamic";

export default async function BookPage({ params }: { params: Promise<{ draftId: string }> }) {
  const { draftId } = await params;
  const sessionId = await getSessionId();

  let draft;
  try {
    if (!sessionId) throw new AppError("NOT_FOUND", "Draft not found.", 404);
    draft = await getDraft(sessionId, draftId);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") {
      return (
        <div className="mx-auto max-w-lg rounded-lg border border-slate-200 bg-white p-8 text-center">
          <h1 className="text-lg font-semibold text-slate-900">We can&apos;t find that draft</h1>
          <p className="mt-2 text-slate-600">
            Drafts belong to the browser that created them and are only kept for a short while.
          </p>
          <Link href="/" className="mt-4 inline-block text-indigo-700 underline">
            Start a new search
          </Link>
        </div>
      );
    }
    throw err;
  }

  const user = await getCurrentUser();
  return <DraftConfirm draft={draft} defaultName={user?.name} />;
}
