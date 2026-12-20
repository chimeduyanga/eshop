/**
 * A `?next=` value is honoured only if it is a path on this site.
 * Rejects absolute URLs, protocol-relative `//host`, backslash tricks `/\host`, and control characters.
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || next.length > 512) return null;
  if (!/^\/(?![/\\])/.test(next)) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return null;
  return next;
}
