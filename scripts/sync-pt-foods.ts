import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
import { base, key, names, type Food } from "../src/services/pt-library";
loadEnvConfig(process.cwd(), true);
const db = new PrismaClient();
async function sync() {
  await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(415221)`;
      const existing = await tx.$queryRaw<
        Food[]
      >`SELECT * FROM "PtFood" WHERE catalog IS NULL`;
      const custom = new Set(existing.map((f) => key(f.name)));
      const claims = new Map<string, string>();
      const items = base.filter((f) => !custom.has(key(f.name)));
      for (const f of [...base, ...existing])
        for (const word of names(f)) {
          const owner = claims.get(word);
          if (owner && owner !== key(f.name))
            throw Error("Ambiguous food: " + word);
          claims.set(word, key(f.name));
        }
      const payload = JSON.stringify(
        items.map(({ cup, measures, ...row }) => ({
          ...row,
          catalog: { cup, measures },
        })),
      );
      await tx.$executeRaw`INSERT INTO "PtFood" ("name","aliases","serving","liquid","source","kcal","catalog")
 SELECT name,aliases,serving,liquid,source,kcal,catalog FROM jsonb_to_recordset(${payload}::jsonb) AS t(name text,aliases text[],serving float8,liquid boolean,source text,kcal float8,catalog jsonb)
 ON CONFLICT ("name") DO UPDATE SET "aliases"=EXCLUDED.aliases,serving=EXCLUDED.serving,liquid=EXCLUDED.liquid,source=EXCLUDED.source,kcal=EXCLUDED.kcal,catalog=EXCLUDED.catalog WHERE "PtFood".catalog IS NOT NULL`;
      const [check] = await tx.$queryRaw<
        { total: number }[]
      >`SELECT count(*)::int as total FROM "PtFood" WHERE catalog IS NOT NULL`;
      if (check.total !== items.length)
        throw Error("Review stale built-in entries before syncing");
      console.log(
        check.total,
        "built-in foods,",
        existing.length,
        "admin entries,",
        claims.size,
        "unique lookup terms",
      );
    },
    { timeout: 30000 },
  );
}
sync()
  .catch((err) => {
    console.error(err.code || "Catalog validation failed", err.meta?.code);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
