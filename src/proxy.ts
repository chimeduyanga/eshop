import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";
import { CALLBACK_PATH, RAW_URL_HEADER } from "@/lib/verifymn/callback-url";
import { rawPathAndQuery } from "@/lib/verifymn/signature";

// Two jobs:
// 1. Redirect signed-out visitors (account, wishlist, checkout, admin). Pages re-check with requireUser()/requireAdmin();
//    this is NOT the authorization layer. It also finishes Google sign-in (exchanges the OAuth verifier).
// 2. Verify.MN callback: hand the route the URL exactly as sent (next.config.ts skipProxyUrlNormalize), because the
//    signature covers the raw path+query. Always overwritten here, so a client can't supply its own value.
const authProxy = auth.middleware({ loginUrl: "/auth/sign-in" });

export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === CALLBACK_PATH) {
    const headers = new Headers(request.headers);
    headers.set(RAW_URL_HEADER, rawPathAndQuery(request.url));
    return NextResponse.next({ request: { headers } });
  }
  return authProxy(request);
}

export const config = {
  matcher: [
    "/account/:path*",
    "/wishlist",
    "/checkout/:path*",
    "/admin/:path*",
    "/api/verify/qpay/callback",
    { source: "/((?!api|_next).*)", has: [{ type: "query", key: "neon_auth_session_verifier" }] },
  ],
};
