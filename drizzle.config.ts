// drizzle-kit configuration (tooling only, not app code). `db:generate` works offline;
// `db:migrate` needs DATABASE_URL and is run manually against Neon, never on deploy.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  strict: true,
  verbose: true,
});
