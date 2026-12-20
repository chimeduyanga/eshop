// Grants (or with --revoke, removes) the admin role. Run: npm run make-admin -- you@example.com [--revoke]
// Updates one row's data in neon_auth."user"; never changes that schema. The user must sign up first.
// The session cookie caches user data for up to 5 minutes: sign out and in again to see the change at once.
import { Pool } from "@neondatabase/serverless";

const email = process.argv.slice(2).find((a) => !a.startsWith("--"))?.trim().toLowerCase();
const revoke = process.argv.includes("--revoke");
if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error("Usage: npm run make-admin -- <email> [--revoke]");

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set — see .env.example");

const pool = new Pool({ connectionString: url });
try {
  const res = await pool.query(`update neon_auth."user" set role = $1 where lower(email) = $2 returning email, role`, [revoke ? "user" : "admin", email]);
  if (res.rowCount === 0) throw new Error(`No user with email ${email}. Sign up on the site first.`);
  console.log(`${res.rows[0].email} → role=${res.rows[0].role}`);
} finally {
  await pool.end();
}
