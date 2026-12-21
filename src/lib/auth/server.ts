import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createNeonAuth } from "@neon/auth/next/server";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  return value;
}

export const auth = createNeonAuth({
  baseUrl: required("NEON_AUTH_BASE_URL"),
  cookies: { secret: required("NEON_AUTH_COOKIE_SECRET") },
});

// One session lookup per request, however many components ask. Reads cookies, so render callers inside <Suspense>.
export const getUser = cache(async () => {
  await connection(); // stop prerendering here, before the SDK touches cookies
  let user;
  try {
    user = (await auth.getSession()).data?.user;
  } catch (error) {
    // proxy.ts refreshes the session before every page, so the SDK should never need to write cookies here. If it
    // still tries (e.g. the refresh in the proxy failed), Next refuses cookie writes during a render: treat this one
    // request as signed out instead of crashing the page; the next request's proxy run repairs the cookies.
    if (error instanceof Error && error.message.startsWith("Cookies can only be modified")) {
      console.warn("[auth] session refresh needed during render; proxy.ts should have done it");
      return null;
    }
    throw error;
  }
  // `role` comes from Neon Auth's admin plugin ("admin" | "user"); the SDK's user type doesn't declare it.
  return user ? (user as typeof user & { role?: string | null }) : null;
});
export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/**
 * Authorization lives here, not in proxy.ts: every page, server action and route handler calls one of these.
 * `next` is where to come back after signing in (must be a path on this site).
 */
export async function requireUser(next?: string) {
  const user = await getUser();
  if (!user) redirect(next ? `/auth/sign-in?next=${encodeURIComponent(next)}` : "/auth/sign-in");
  return user;
}

/** Non-admins get a 404, so the admin area's existence isn't confirmed to them. */
export async function requireAdmin() {
  const user = await requireUser("/admin");
  if (user.role !== "admin") notFound();
  return user;
}

/** For route handlers: no redirects, just null when the caller is not signed in. */
export const isAdmin = (user: SessionUser | null) => user?.role === "admin";
