import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * The CLI connects straight to Postgres (DATABASE_URL_UNPOOLED, Neon's direct
 * host), not through the pooler: migrations take locks and use prepared
 * statements a transaction pooler does not keep. The app itself goes through
 * the pooler (DATABASE_URL, see src/index.ts). Both are set by the Neon
 * integration on Vercel and pulled into `.env`, never written in the
 * repository.
 *
 * Generating the client needs no database, so a build without the URL
 * (Vercel's, CI's) still works; a migration without it stops with Prisma's
 * own "no datasource url" error.
 */
const url = process.env.DATABASE_URL_UNPOOLED;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  ...(url ? { datasource: { url } } : {}),
});
