import { AppError } from "./validation";

// Very small in-memory limiter. Good enough for one server instance (a demo or
// a student deployment); a real multi-instance setup would use Redis or the
// platform's own rate limiting.
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    const wait = Math.ceil((windowMs - (now - recent[0])) / 1000);
    throw new AppError("RATE_LIMITED", `Too many attempts. Please try again in ${wait}s.`, 429);
  }
  recent.push(now);
  hits.set(key, recent);

  // keep the map from growing forever
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  }
}
