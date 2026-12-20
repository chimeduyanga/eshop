import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

// Pooled URL for app traffic; the WebSocket Pool is required for transactions (checkout, cart merge, markPaid).
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set (see .env.example)");

export const pool = new Pool({ connectionString });
export const db = drizzle({ client: pool, schema });
export type Db = typeof db;
