"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { registerWebMcp } from "@/lib/webmcp/tools";

type Status = "checking" | "registered" | "unsupported";

const noSubscribe = () => () => {};
const detect = (): Status =>
  typeof document.modelContext?.registerTool === "function" ? "registered" : "unsupported";

// Lives in the root layout so the tools stay registered while the user
// navigates between pages.
export function WebMcpProvider() {
  const router = useRouter();
  // "checking" on the server and during hydration, the real answer afterwards
  const status = useSyncExternalStore(noSubscribe, detect, () => "checking" as Status);

  useEffect(() => {
    const { supported, cleanup } = registerWebMcp((reviewUrl) => router.push(reviewUrl));
    document.documentElement.dataset.webmcp = supported ? "registered" : "unsupported";
    return cleanup;
  }, [router]);

  return (
    <span
      data-testid="webmcp-status"
      className="inline-flex items-center gap-1.5 text-xs text-slate-500"
      title="WebMCP lets a browser agent search and draft bookings through this page"
    >
      <span
        aria-hidden
        className={
          "h-2 w-2 rounded-full " +
          (status === "registered" ? "bg-emerald-500" : status === "unsupported" ? "bg-slate-300" : "bg-amber-400")
        }
      />
      {status === "registered"
        ? "WebMCP tools registered"
        : status === "unsupported"
          ? "WebMCP not available in this browser"
          : "Checking WebMCP…"}
    </span>
  );
}
