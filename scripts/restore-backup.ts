/**
 * Puts a backup file (.json.gz from the Backups page) back into a database.
 *
 *   npm run db:restore -- <file.json.gz>          check the file only (nothing is changed)
 *   npm run db:restore -- <file.json.gz> --yes    REPLACE all data in DATABASE_URL with the backup
 *
 * The database must already have the tables (run `npx prisma migrate deploy`
 * first on a new database). Everything runs in one transaction: if any row
 * fails, nothing is changed.
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { PrismaClient } from "@prisma/client";
import { assertBackup, decodeRow, delegateName, insertOrder, models } from "@/lib/backup-format";

type Delegate = {
  deleteMany: (args?: object) => Promise<{ count: number }>;
  createMany: (args: { data: object[] }) => Promise<{ count: number }>;
};

async function main() {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) throw new Error("Give the backup file: npm run db:restore -- <file.json.gz> [--yes]");
  const apply = flags.includes("--yes");

  const raw = readFileSync(file);
  const json = file.endsWith(".gz") ? gunzipSync(raw).toString("utf8") : raw.toString("utf8");
  const backup: unknown = JSON.parse(json);
  assertBackup(backup);

  const byName = new Map(models().map((m) => [m.name, m]));
  const order = insertOrder();
  console.log(`Backup made ${backup.createdAt} (migration ${backup.migration ?? "unknown"})`);
  for (const name of order) console.log(`  ${name}: ${backup.tables[name]?.length ?? 0} rows`);
  const unknown = Object.keys(backup.tables).filter((n) => !byName.has(n));
  if (unknown.length) console.log(`  Not in this app's schema (skipped): ${unknown.join(", ")}`);

  if (!apply) {
    console.log("\nFile checked. Nothing was changed. Add --yes to replace the data in DATABASE_URL.");
    return;
  }

  const prisma = new PrismaClient();
  try {
    await prisma.$transaction(
      async (tx) => {
        const client = tx as unknown as Record<string, Delegate>;
        for (const name of [...order].reverse()) await client[delegateName(name)].deleteMany();
        for (const name of order) {
          const rows = backup.tables[name] ?? [];
          const model = byName.get(name)!;
          for (let i = 0; i < rows.length; i += 500) {
            await client[delegateName(name)].createMany({ data: rows.slice(i, i + 500).map((r) => decodeRow(model, r)) });
          }
        }
      },
      { timeout: 300_000, maxWait: 30_000 },
    );
    console.log("\nRestore finished.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
