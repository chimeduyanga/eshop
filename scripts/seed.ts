// Seeds the Neon database. Run: npm run db:seed  [-- --reset] [-- --anchor=YYYY-MM-DD]
// --reset wipes app tables only (never neon_auth). The same --anchor always produces identical data.
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as s from "../src/db/schema.ts";
import { createHash } from "node:crypto";
import { anchorFrom, fingerprint, seedDatabase } from "./seed-core.ts";
import { isProductionDeploy } from "../src/lib/deploy-env.ts";

// Seed orders are fake (@example.com customers): never load them into production.
if (isProductionDeploy() || process.env.NODE_ENV === "production") {
  throw new Error("Refusing to seed a production environment.");
}
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set — see .env.example");

const anchorArg = process.argv.find((a) => a.startsWith("--anchor="))?.slice("--anchor=".length);
const pool = new Pool({ connectionString: url });
const db = drizzle({ client: pool, schema: s });

seedDatabase(db, { anchor: anchorFrom(anchorArg), reset: process.argv.includes("--reset") })
  .then(async (r) => {
    console.log(
      `Seeded ${r.categories} categories, ${r.products} products, ${r.variants} variants, ${r.reviews} reviews, ${r.orders} orders, ${r.refunds} refunds` +
        (r.ownerEmail ? " (+ owner orders for the first signed-up user)" : ""),
    );
    // Same anchor + same neon_auth users => same fingerprint (phase-1 acceptance check).
    const fp = await fingerprint(db);
    console.log("data fingerprint:", createHash("sha256").update(JSON.stringify(fp)).digest("hex").slice(0, 16));
  })
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
