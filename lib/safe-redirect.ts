// "?next=" must be a path on this site. Anything else (https://evil.com, //evil.com)
// falls back to the home page so the sign-in form can't be used as an open redirect.
export function safeNext(value: string | string[] | undefined): string {
  const next = Array.isArray(value) ? value[0] : value;
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  return next;
}
