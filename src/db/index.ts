import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// DATABASE_URL is Neon's pooled connection string.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Lets Vercel close idle connections before it suspends the function.
attachDatabasePool(pool);

export const db = drizzle({ client: pool });
