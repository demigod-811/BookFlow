"use client";

import { useRef, useState } from "react";
import { SlotList } from "@/components/slot-list";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { api, type ApiError } from "@/lib/client/api";
import { CLOSE_HOUR, EQUIPMENT, EQUIPMENT_LABELS, LAYOUTS, LAYOUT_LABELS, OPEN_HOUR } from "@/lib/config";
import { criteriaChips } from "@/lib/format";
import type { SearchResult } from "@/lib/services/types";
import { formatHour, prettyDate } from "@/lib/time";

const HOURS = Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, i) => OPEN_HOUR + i);

// Browsers with WebMCP add these to SubmitEvent for declarative tools.
type AgentSubmitEvent = SubmitEvent & {
  agentInvoked?: boolean;
  respondWith?: (result: Promise<unknown>) => void;
};

// The form is also exposed as a declarative WebMCP tool. React doesn't know
// these attributes so they go in through a spread.
const declarativeToolAttrs = {
  toolname: "search_availability_form",
  tooldescription:
    "Search BookFlow for free one-hour room slots on a day. Fill in a date (YYYY-MM-DD), optionally the earliest start hour, " +
    "the number of people and any equipment. Results list slot ids; nothing is booked.",
  toolautosubmit: "",
} as Record<string, string>;

export function SearchForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);

  async function runSearch(form: HTMLFormElement) {
    const data = new FormData(form);
    const body: Record<string, unknown> = { date: String(data.get("date") ?? "") };

    // empty fields are left out so the backend applies its own defaults
    const from = String(data.get("fromHour") ?? "");
    if (from !== "") body.fromHour = from;
    const capacity = String(data.get("capacity") ?? "").trim();
    if (capacity !== "") body.capacity = capacity;
    const equipment = data.getAll("equipment").map(String);
    if (equipment.length) body.equipment = equipment;
    const layout = String(data.get("layout") ?? "");
    if (layout) body.layout = layout;

    setLoading(true);
    setError(null);
    const res = await api<SearchResult>("/api/slots/search", { body });
    setLoading(false);
    if (res.ok) {
      setResult(res.data);
      return { ok: true as const, ...res.data };
    }
    setResult(null);
    setError(res.error);
    return { ok: false as const, error: res.error };
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as AgentSubmitEvent;
    const promise = runSearch(e.currentTarget);
    if (native.agentInvoked && native.respondWith) native.respondWith(promise);
  }

  function setDate(value: string) {
    if (dateRef.current) dateRef.current.value = value;
  }

  const fieldError = (field: string) => error?.issues?.find((i) => i.field === field)?.message;
  const dateError = fieldError("date") ?? (error?.code?.includes("DATE") ? error.message : undefined);

  return (
    <div>
      <form ref={formRef} onSubmit={onSubmit} noValidate {...declarativeToolAttrs} aria-label="Search availability">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="sf-date">Date</Label>
            <Input
              id="sf-date"
              name="date"
              ref={dateRef}
              placeholder="YYYY-MM-DD"
              autoComplete="off"
              aria-invalid={dateError ? true : undefined}
              aria-describedby="sf-date-help"
              // @ts-expect-error declarative WebMCP attribute
              toolparamdescription="Day to search as YYYY-MM-DD, or 'today' / 'tomorrow'. Bookings open up to 14 days ahead."
            />
            <p id="sf-date-help" className="mt-1 text-xs text-slate-500">
              Use YYYY-MM-DD, or{" "}
              <button type="button" className="underline" onClick={() => setDate("today")}>
                today
              </button>{" "}
              /{" "}
              <button type="button" className="underline" onClick={() => setDate("tomorrow")}>
                tomorrow
              </button>
            </p>
          </div>

          <div>
            <Label htmlFor="sf-from">Earliest start</Label>
            <Select
              id="sf-from"
              name="fromHour"
              defaultValue=""
              // @ts-expect-error declarative WebMCP attribute
              toolparamdescription="Earliest start hour on a 24 hour clock (8 to 19). Leave empty for any time."
            >
              <option value="">Any time</option>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {formatHour(h)}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="sf-capacity">People</Label>
            <Input
              id="sf-capacity"
              name="capacity"
              inputMode="numeric"
              placeholder="e.g. 4"
              autoComplete="off"
              aria-invalid={fieldError("capacity") ? true : undefined}
              // @ts-expect-error declarative WebMCP attribute
              toolparamdescription="How many people the room must hold (1 to 20)."
            />
          </div>

          <div>
            <Label htmlFor="sf-layout">Layout</Label>
            <Select id="sf-layout" name="layout" defaultValue="">
              <option value="">Any layout</option>
              {LAYOUTS.map((l) => (
                <option key={l} value={l}>
                  {LAYOUT_LABELS[l]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <fieldset className="mt-4">
          <legend className="mb-1 text-sm font-medium text-slate-800">Equipment</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {EQUIPMENT.map((e) => (
              <label key={e} className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="equipment" value={e} className="h-4 w-4 accent-indigo-600" />
                {EQUIPMENT_LABELS[e]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 flex items-center gap-3">
          <Button type="submit" disabled={loading}>
            {loading ? "Searching…" : "Search slots"}
          </Button>
          <button
            type="button"
            className="text-sm text-slate-500 underline underline-offset-2"
            onClick={() => {
              formRef.current?.reset();
              setError(null);
              setResult(null);
            }}
          >
            Clear
          </button>
        </div>
      </form>

      <div aria-live="polite" className="mt-5" data-testid="search-feedback">
        {error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="search-error" data-code={error.code}>
            <p className="font-medium">{error.message}</p>
            {error.issues
              ?.filter((i) => i.message !== error.message)
              .map((i) => (
                <p key={i.field + i.message}>
                  {i.field}: {i.message}
                </p>
              ))}
            {error.candidates && (
              <p className="mt-2 flex flex-wrap items-center gap-2">
                Did you mean
                {error.candidates.map((c) => (
                  <Button key={c} size="sm" variant="outline" onClick={() => setDate(c)}>
                    {prettyDate(c)}
                  </Button>
                ))}
              </p>
            )}
          </div>
        )}

        {result && (
          <div data-testid="search-results">
            <p className="mb-2 text-sm text-slate-600">
              <strong>{result.total}</strong> free slot{result.total === 1 ? "" : "s"} ·{" "}
              {criteriaChips(result.criteria).join(" · ")}
            </p>
            {result.slots.length > 0 ? (
              <SlotList
                slots={result.slots}
                criteria={result.criteria}
                limit={8}
                onUnavailable={() => formRef.current && runSearch(formRef.current)}
              />
            ) : (
              <p className="rounded-md bg-slate-50 px-3 py-3 text-sm text-slate-600">{result.hint}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
