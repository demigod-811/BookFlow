// Tiny fetch wrapper shared by every client component and the WebMCP tools,
// so they all talk to the backend the same way and read errors the same way.

export type ApiError = {
  code: string;
  message: string;
  issues?: { field: string; message: string }[];
  candidates?: string[];
  criteria?: unknown;
  freshSlots?: unknown[];
};

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiError };

export async function api<T>(url: string, init?: { method?: string; body?: unknown }): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
      headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json?.error ?? { code: "INTERNAL", message: "Unexpected response from the server." },
      };
    }
    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      status: 0,
      error: { code: "NETWORK", message: "Could not reach the server. Check your connection and try again." },
    };
  }
}
