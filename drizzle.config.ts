// drizzle-kit configuration (tooling only, not app code). `db:generate` works offline;
// `db:migrate` needs DATABASE_URL and is run manually against Neon, never on deploy.
import { defineConfig } from "drizzle-kit";

// Commands that talk to a real database. `generate` only diffs the schema offline.
const NEEDS_DATABASE = ["migrate", "push", "pull", "studio"];
const command = process.argv.find((arg) => NEEDS_DATABASE.includes(arg));
const url = process.env.DATABASE_URL;

if (command && !url) {
  throw new Error(
    `DATABASE_URL is not set: "drizzle-kit ${command}" needs a database. Set it in the shell for this command (drizzle-kit does not load .env.local), e.g. PowerShell: $env:DATABASE_URL="<url>"; pnpm db:migrate`,
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: url ?? "",
  },
  strict: true,
  verbose: true,
});
