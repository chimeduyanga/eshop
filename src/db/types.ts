import type { PgDatabase } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/**
 * Any drizzle Postgres database or transaction with our schema: Neon in the app, PGlite in tests.
 * Payment/checkout code takes one of these instead of importing the app's `db`, so it can be tested.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppDb = PgDatabase<any, typeof schema>;
