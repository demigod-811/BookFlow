"use client";

import { RotateCcw, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SlotList } from "@/components/slot-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AssistantReply } from "@/lib/assistant/converse";
import { api } from "@/lib/client/api";
import { formatHour, prettyDate } from "@/lib/time";

type Message =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; data?: AssistantReply }
  | { role: "error"; text: string };

const EXAMPLES = ["Find a room for four after 3 pm", "Need a projector room for 10 tomorrow morning"];

export function AssistantPanel() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [state, setState] = useState<AssistantReply | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, loading]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || loading) return;
    setMessages((m) => [...m, { role: "user", text: message }]);
    setInput("");
    setLoading(true);
    const res = await api<AssistantReply>("/api/assistant", { body: { message, conversationId } });
    setLoading(false);
    if (!res.ok) {
      setMessages((m) => [...m, { role: "error", text: res.error.message }]);
      return;
    }
    setConversationId(res.data.conversationId);
    setState(res.data);
    setMessages((m) => [...m, { role: "assistant", text: res.data.reply, data: res.data }]);
  }

  function reset() {
    setMessages([]);
    setConversationId(undefined);
    setState(null);
    setInput("");
  }

  // refresh the last search (used if a slot got taken while the list was open)
  async function refreshLast() {
    if (state?.search) await send("Check again please");
  }

  const known = state?.collected;

  return (
    <section aria-labelledby="assistant-title" className="flex h-full flex-col">
      <div className="flex items-center justify-between">
        <h2 id="assistant-title" className="text-lg font-semibold text-slate-900">
          Booking assistant
        </h2>
        {messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw size={14} aria-hidden /> Start over
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Describe what you need in your own words. If I&apos;m missing something I&apos;ll ask, and I&apos;ll remember what you already told me.
      </p>

      {known && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="assistant-collected" aria-label="What I understood so far">
          {known.date && <Badge tone="indigo">{prettyDate(known.date)}</Badge>}
          {known.fromHour !== undefined && <Badge tone="indigo">from {formatHour(known.fromHour)}</Badge>}
          {known.capacity !== undefined && <Badge tone="indigo">{known.capacity} people</Badge>}
          {state?.unresolved.map((u) => (
            <Badge key={u.field} tone="amber" data-testid="assistant-missing">
              needs {u.field}
            </Badge>
          ))}
        </div>
      )}

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        className="mt-3 min-h-40 flex-1 space-y-3 overflow-y-auto rounded-lg bg-slate-50 p-3"
        data-testid="assistant-log"
      >
        {messages.length === 0 && (
          <div className="text-sm text-slate-500">
            <p>Try something like:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setInput(ex)}
                  className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 hover:bg-slate-100"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div
              className={
                "max-w-[92%] rounded-lg px-3 py-2 text-sm " +
                (m.role === "user"
                  ? "bg-indigo-600 text-white"
                  : m.role === "error"
                    ? "border border-red-200 bg-red-50 text-red-800"
                    : "border border-slate-200 bg-white text-slate-800")
              }
              data-role={m.role}
            >
              <p>{m.text}</p>
              {m.role === "assistant" && m.data?.search && m.data.search.slots.length > 0 && i === messages.length - 1 && (
                <div className="mt-3">
                  <SlotList
                    slots={m.data.search.slots}
                    criteria={m.data.search.criteria}
                    limit={4}
                    onUnavailable={refreshLast}
                  />
                </div>
              )}
              {m.role === "assistant" && m.data && (
                <p className="mt-2 text-[11px] text-slate-400">
                  {m.data.via === "model" ? "Understood by Gemini" : "Understood by the basic parser"}
                </p>
              )}
            </div>
          </div>
        ))}
        {loading && <p className="text-sm text-slate-500">Thinking…</p>}
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="assistant-input" className="sr-only">
          Message the booking assistant
        </label>
        <Input
          id="assistant-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={messages.length ? "Reply here…" : "e.g. a room for four after 3 pm"}
          maxLength={500}
          autoComplete="off"
        />
        <Button type="submit" disabled={loading || !input.trim()} aria-label="Send">
          <Send size={16} aria-hidden />
        </Button>
      </form>
    </section>
  );
}
