import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Next.js stores local secrets in `.env.local`.
config({ path: ".env.local", quiet: true });

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Drizzle Kit runs session-level DDL, so use the direct (non-pooled) URL.
  dbCredentials: {
    url:
      process.env.DATABASE_URL_UNPOOLED ??
      process.env.DATABASE_URL ??
      "",
  },
  strict: true,
  verbose: true,
});
