import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";
import { CALLBACK_PATH, RAW_URL_HEADER } from "@/lib/verifymn/callback-url";
import { rawPathAndQuery } from "@/lib/verifymn/signature";

// Three jobs:
// 1. Redirect signed-out visitors (account, wishlist, checkout, admin). Pages re-check with requireUser()/requireAdmin();
//    this is NOT the authorization layer. It also finishes Google sign-in (exchanges the OAuth verifier).
// 2. Keep the Neon Auth session fresh on EVERY page, public ones included. The SDK caches the session in a signed
//    cookie for 5 minutes; when that runs out (or the session itself is refreshed/expired), getSession() would have
//    to write cookies — which Next forbids while rendering a page ("Cookies can only be modified in a Server Action
//    or Route Handler"). Refreshing here instead, and handing the new cookies to the render, keeps getUser() a
//    read-only cache hit.
// 3. Verify.MN callback: hand the route the URL exactly as sent (next.config.ts skipProxyUrlNormalize), because the
//    signature covers the raw path+query. Always overwritten here, so a client can't supply its own value.
const LOGIN_URL = "/auth/sign-in";
const PROTECTED = ["/account", "/wishlist", "/checkout", "/admin"];
const COOKIE_PREFIX = "__Secure-neon-auth";

const protectedProxy = auth.middleware({ loginUrl: LOGIN_URL });

// The SDK's middleware only skips the redirect for listed public routes, so a public page gets an instance that lists
// its own top-level segment ("/" or "/products", which also covers "/products/…"). One instance per segment, reused.
const publicProxies = new Map<string, ReturnType<typeof auth.middleware>>();
function publicProxy(pathname: string) {
  const segment = pathname === "/" ? "/" : `/${pathname.split("/")[1]}`;
  let proxy = publicProxies.get(segment);
  if (!proxy) publicProxies.set(segment, (proxy = auth.middleware({ loginUrl: LOGIN_URL, publicRoutes: [segment] })));
  return proxy;
}

const isProtected = (pathname: string) => PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/**
 * The SDK puts refreshed cookies on the response only, but getSession() in the page reads the REQUEST's Cookie header.
 * Rewrite that header with the new values (dropping deleted ones) so the render sees the fresh session.
 */
function forwardAuthCookies(request: NextRequest, response: NextResponse) {
  // The SDK appends Set-Cookie after the response is built, so response.cookies hasn't parsed them: re-read the headers.
  const parsed = new NextResponse(null, { headers: new Headers(response.headers) }).cookies.getAll();
  const updates = parsed.filter((c) => c.name.startsWith(COOKIE_PREFIX));
  if (updates.length === 0 || response.headers.has("location")) return response;

  const jar = new Map(request.cookies.getAll().map((c) => [c.name, c.value]));
  for (const c of updates) {
    const expired = c.value === "" || c.maxAge === 0 || (c.expires != null && new Date(c.expires).getTime() <= Date.now());
    if (expired) jar.delete(c.name);
    else jar.set(c.name, c.value);
  }
  const headers = new Headers(request.headers);
  headers.set("cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
  headers.set("x-neon-auth-middleware", "true");

  const next = NextResponse.next({ request: { headers } });
  for (const cookie of response.headers.getSetCookie()) next.headers.append("set-cookie", cookie);
  return next;
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === CALLBACK_PATH) {
    const headers = new Headers(request.headers);
    headers.set(RAW_URL_HEADER, rawPathAndQuery(request.url));
    return NextResponse.next({ request: { headers } });
  }
  const run = isProtected(pathname) ? protectedProxy : publicProxy(pathname);
  return forwardAuthCookies(request, await run(request));
}

export const config = {
  matcher: [
    // Every page (API routes, Next internals and files with an extension are skipped).
    "/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)",
    "/api/verify/qpay/callback",
  ],
};
