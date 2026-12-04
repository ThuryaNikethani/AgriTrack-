import { Prisma } from "@prisma/client";

/**
 * Backup file format: every table of the database as JSON, gzipped.
 * Shared by the backup job (lib/backup.ts) and the restore script
 * (scripts/restore-backup.ts). The tables come from the Prisma schema, so a
 * new table is included without changing this file.
 */
export const BACKUP_FORMAT = "agritrack-backup";
export const BACKUP_VERSION = 1;

export type BackupFile = {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  /** Latest database migration when the backup was made. */
  migration: string | null;
  /** Rows per model, e.g. { Crop: [...], Harvest: [...] }. */
  tables: Record<string, Record<string, unknown>[]>;
};

type Model = (typeof Prisma.dmmf.datamodel.models)[number];

export function models(): readonly Model[] {
  return Prisma.dmmf.datamodel.models;
}

/** The Prisma client property for a model: HarvestPhoto -> harvestPhoto. */
export function delegateName(model: string) {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

/** Plain columns of a model (no relation fields). */
export function scalarFields(model: Model) {
  return model.fields.filter((f) => f.kind === "scalar" || f.kind === "enum");
}

/**
 * Models in an order where every table comes after the tables it points to,
 * so rows can be inserted in this order (and deleted in reverse).
 */
export function insertOrder(): string[] {
  const all = models();
  const deps = new Map(
    all.map((m) => [
      m.name,
      new Set(
        m.fields
          .filter((f) => f.kind === "object" && (f.relationFromFields?.length ?? 0) > 0 && f.type !== m.name)
          .map((f) => f.type),
      ),
    ]),
  );
  const order: string[] = [];
  const done = new Set<string>();
  const visit = (name: string, path: Set<string>) => {
    if (done.has(name)) return;
    if (path.has(name)) throw new Error(`Circular relation at ${name}`);
    path.add(name);
    for (const d of deps.get(name) ?? []) visit(d, path);
    path.delete(name);
    done.add(name);
    order.push(name);
  };
  for (const m of all) visit(m.name, new Set());
  return order;
}

/** A database value as JSON: dates as ISO text, money as text (exact), files as base64. */
export function encodeValue(value: unknown, type: string): unknown {
  if (value === null || value === undefined) return null;
  switch (type) {
    case "DateTime":
      return (value as Date).toISOString();
    case "Decimal":
      return String(value);
    case "Bytes":
      return Buffer.from(value as Uint8Array).toString("base64");
    case "BigInt":
      return String(value);
    default:
      return value;
  }
}

/** The reverse of encodeValue, ready for Prisma createMany. */
export function decodeValue(value: unknown, type: string): unknown {
  if (value === null || value === undefined) return type === "Json" ? Prisma.DbNull : null;
  switch (type) {
    case "DateTime":
      return new Date(value as string);
    case "Decimal":
      return new Prisma.Decimal(value as string);
    case "Bytes":
      return new Uint8Array(Buffer.from(value as string, "base64"));
    case "BigInt":
      return BigInt(value as string);
    default:
      return value;
  }
}

export function encodeRow(model: Model, row: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const f of scalarFields(model)) out[f.name] = encodeValue(row[f.name], f.type);
  return out;
}

export function decodeRow(model: Model, row: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const f of scalarFields(model)) {
    if (f.name in row) out[f.name] = decodeValue(row[f.name], f.type);
  }
  return out;
}

/** Checks that a parsed file is an AgriTrack backup. */
export function assertBackup(data: unknown): asserts data is BackupFile {
  const d = data as Partial<BackupFile> | null;
  if (!d || d.format !== BACKUP_FORMAT || typeof d.tables !== "object") {
    throw new Error("This is not an AgriTrack backup file.");
  }
  if ((d.version ?? 0) > BACKUP_VERSION) throw new Error(`Backup version ${d.version} is newer than this app understands.`);
}
