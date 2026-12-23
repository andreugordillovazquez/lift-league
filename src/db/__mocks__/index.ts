import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

// Tests that call vi.mock("@/db") get an in-memory Postgres with the real
// migrations applied.
export const db = drizzle({ client: new PGlite() });

await migrate(db, { migrationsFolder: "./drizzle" });
