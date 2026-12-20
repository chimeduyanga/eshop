// Phase-1 check without Neon: applies the real migrations to an in-memory Postgres (PGlite),
// seeds twice with --reset and the same anchor, and asserts every app table is identical.
// Run: npm run db:verify
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as s from "../src/db/schema.ts";
import { anchorFrom, fingerprint, seedDatabase } from "./seed-core.ts";

const client = new PGlite({ extensions: { pg_trgm } });
// Stand-in for the table Neon Auth owns (migrations reference it but never create it).
await client.exec(`create schema neon_auth;
  create table neon_auth."user" (id uuid primary key, name text not null, email text not null, role text);
  insert into neon_auth."user" values ('00000000-0000-4000-8000-000000000001', 'Owner', 'owner@example.com', 'admin');`);

const db = drizzle({ client, schema: s });
await migrate(db, { migrationsFolder: "./drizzle" });

const anchor = anchorFrom("2026-12-18");
const first = await seedDatabase(db, { anchor, reset: false });
const a = await fingerprint(db);

let refusedWithoutReset = false;
try {
  await seedDatabase(db, { anchor, reset: false });
} catch {
  refusedWithoutReset = true;
}

await seedDatabase(db, { anchor, reset: true });
const b = await fingerprint(db);

const diff = Object.keys(a).filter((t) => a[t] !== b[t]);
const futureEvents = (await client.query<{ n: number }>(`select count(*)::int n from order_events where created_at > $1`, [anchor])).rows[0].n;
const badPaid = (
  await client.query<{ n: number }>(
    `select count(*)::int n from orders o where o.status in ('paid','processing','shipped','delivered','refunded','partially_refunded')
       and not exists (select 1 from payments p where p.order_id = o.id and p.status = 'paid' and p.amount_mnt = o.total_mnt)`,
  )
).rows[0].n;
const minId = (await client.query<{ n: number }>(`select min(id)::int n from orders`)).rows[0].n;
const search = (
  await client.query<{ slug: string }>(
    `select slug from products where search_tsv @@ plainto_tsquery('simple', 'ваар') or name % 'Dune Vase' order by slug`,
  )
).rows.map((r) => r.slug);

console.log("seed result:", first);
console.table(Object.fromEntries(Object.entries(a).map(([t, v]) => [t, { rows: Number(v.split(":")[0]) }])));
const checks = {
  "re-seed (--reset, same anchor) is identical": diff.length === 0,
  "seed without --reset refuses when data exists": refusedWithoutReset,
  "no order event after the anchor": futureEvents === 0,
  "every paid-or-later order has a matching paid payment": badPaid === 0,
  "order ids start at 1001": minId === 1001,
  "Mongolian full-text + trigram search works": search.length > 0,
};
console.table(checks);
if (diff.length) console.error("Tables that differ:", diff);
console.log("search 'ваар' / ~'Dune Vase':", search);
await client.close();
if (Object.values(checks).some((ok) => !ok)) process.exit(1);
