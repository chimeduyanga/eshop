import { getUploadAuthParams } from "@imagekit/next/server";
import { getUser, isAdmin } from "@/lib/auth/server";
import { mediaEnv } from "@/lib/env";

// Signed, short-lived upload parameters for the product editor. Admin only; the private key never leaves the server.
export async function GET() {
  const user = await getUser();
  if (!isAdmin(user)) return Response.json({ error: "Not found" }, { status: 404 });
  let env;
  try {
    env = mediaEnv();
  } catch {
    return Response.json({ error: "ImageKit тохируулаагүй байна (.env-д IMAGEKIT_* түлхүүрүүд)." }, { status: 503 });
  }
  const { token, expire, signature } = getUploadAuthParams({
    privateKey: env.IMAGEKIT_PRIVATE_KEY,
    publicKey: env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    expire: Math.floor(Date.now() / 1000) + 10 * 60,
  });
  return Response.json({ token, expire, signature, publicKey: env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY }, { headers: { "Cache-Control": "no-store" } });
}
