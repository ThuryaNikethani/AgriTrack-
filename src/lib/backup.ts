import { gzipSync } from "node:zlib";
import { prisma } from "@/lib/prisma";
import { BACKUP_FORMAT, BACKUP_VERSION, delegateName, encodeRow, models, type BackupFile } from "@/lib/backup-format";
import { deleteBackupFiles, isCloudinaryConfigured, listBackupFiles, uploadBackupFile } from "@/lib/cloudinary";

/** How many saved backups are kept on Cloudinary (older ones are removed). */
export const BACKUPS_KEPT = 12;

type Delegate = { findMany: (args?: object) => Promise<Record<string, unknown>[]> };

/** Every table of the database, as a backup object. */
export async function buildBackup(): Promise<BackupFile> {
  const tables: BackupFile["tables"] = {};
  for (const model of models()) {
    const delegate = (prisma as unknown as Record<string, Delegate>)[delegateName(model.name)];
    const rows = await delegate.findMany();
    tables[model.name] = rows.map((r) => encodeRow(model, r));
  }
  let migration: string | null = null;
  try {
    const [last] = await prisma.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`;
    migration = last?.migration_name ?? null;
  } catch {
    // no migrations table (e.g. a database made with db push)
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: new Date().toISOString(), migration, tables };
}

/** The backup as a gzipped JSON file. */
export async function buildBackupFile(): Promise<{ name: string; data: Buffer; rows: number }> {
  const backup = await buildBackup();
  const rows = Object.values(backup.tables).reduce((n, t) => n + t.length, 0);
  const stamp = backup.createdAt.slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  return { name: `agritrack-backup-${stamp}`, data: gzipSync(JSON.stringify(backup)), rows };
}

/** Makes a backup, saves it on Cloudinary and removes the oldest beyond BACKUPS_KEPT. */
export async function saveBackup() {
  if (!isCloudinaryConfigured()) throw new Error("Cloudinary is not set up (CLOUDINARY_URL).");
  const file = await buildBackupFile();
  const saved = await uploadBackupFile(file.data, file.name);
  const all = await listBackupFiles();
  const old = all.slice(BACKUPS_KEPT).map((b) => b.publicId);
  await deleteBackupFiles(old);
  return { ...saved, rows: file.rows, removed: old.length };
}
