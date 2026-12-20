// Shared by proxy.ts and the callback route.
export const CALLBACK_PATH = "/api/verify/qpay/callback";
/** Set by proxy.ts on the callback route only: the path+query as the client sent it (never trusted from the client). */
export const RAW_URL_HEADER = "x-maison-raw-url";

/** A query parameter read from a raw (still percent-encoded) path+query. */
export function rawQueryParam(pathAndQuery: string, name: string) {
  const i = pathAndQuery.indexOf("?");
  return i === -1 ? null : new URLSearchParams(pathAndQuery.slice(i + 1)).get(name);
}
