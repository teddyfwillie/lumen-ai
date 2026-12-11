/**
 * Applies Drizzle migrations over Neon's HTTP driver.
 *
 * Run with: npm run db:migrate
 */
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!url) {
  throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL must be set");
}

const sql = neon(url);
const db = drizzle(sql);

await migrate(db, { migrationsFolder: "./drizzle" });

console.log("Migrations applied.");
