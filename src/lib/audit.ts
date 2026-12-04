import type { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

/** The kinds of records whose changes are logged. */
export const AUDIT_ENTITIES = [
  "batch",
  "crop",
  "harvest",
  "harvestPhoto",
  "fertilizer",
  "fertilizerUsage",
  "fertilizerPurchase",
  "inventoryItem",
  "inventoryMovement",
  "sale",
  "payment",
  "customer",
  "expense",
  "user",
  "accountRequest",
] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];

/** A change to one field: what it was and what it became. */
export type FieldChange = { from: AuditValue; to: AuditValue };
export type AuditValue = string | number | boolean | null;

/** Fields that are never logged: ids, timestamps, secrets and file contents. */
const HIDDEN = /^(id|.*Id|createdAt|updatedAt|passwordHash|reset.*|data|thumb|guideSeenAt|storageKey|pin.*)$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

/** Turns a database value into plain JSON (dates as ISO text, money as a number). */
export function plainValue(v: unknown): AuditValue | undefined {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "number" || typeof v === "boolean" || typeof v === "string") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "object" && "toNumber" in v && typeof (v as { toNumber: unknown }).toNumber === "function") {
    return (v as { toNumber: () => number }).toNumber(); // Prisma Decimal
  }
  return undefined; // relations, arrays, bytes: not logged
}

/** The loggable fields of a record. */
export function snapshot(record: Record<string, unknown> | null | undefined): Record<string, AuditValue> {
  const out: Record<string, AuditValue> = {};
  for (const [k, v] of Object.entries(record ?? {})) {
    if (HIDDEN.test(k)) continue;
    const value = plainValue(v);
    if (value !== undefined) out[k] = value;
  }
  return out;
}

/** The fields that changed between two versions of a record. */
export function diff(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): Record<string, FieldChange> {
  const a = snapshot(before);
  const b = snapshot(after);
  const out: Record<string, FieldChange> = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const from = a[key] ?? null;
    const to = b[key] ?? null;
    if (from === to) continue;
    // Dates in this system are calendar days: a different time on the same day is not a change.
    if (typeof from === "string" && typeof to === "string" && ISO.test(from) && ISO.test(to) && dayLabel(new Date(from)) === dayLabel(new Date(to))) {
      continue;
    }
    out[key] = { from, to };
  }
  return out;
}

type AuditEntry = {
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string | null;
  /** What the record is, in words, e.g. "Tomato (Bed A)". */
  label: string;
  /** The record before the change (updates and deletes). */
  before?: Record<string, unknown> | null;
  /** The record after the change (creates and updates). */
  after?: Record<string, unknown> | null;
};

/**
 * Saves who did what to the activity log. A failure here is only written to
 * the server log, so it never stops the change itself.
 */
export async function audit(entry: AuditEntry) {
  try {
    let changes: Prisma.InputJsonValue | undefined;
    if (entry.action === "UPDATE") {
      const d = diff(entry.before, entry.after);
      if (Object.keys(d).length === 0) return; // saved without changing anything
      changes = d;
    } else {
      changes = snapshot(entry.action === "CREATE" ? entry.after : entry.before);
    }
    const session = await auth().catch(() => null);
    const user = session?.user;
    await prisma.auditLog.create({
      data: {
        userId: user?.id ?? null,
        userName: user?.name ?? user?.email ?? "System",
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        label: entry.label.slice(0, 300),
        changes,
      },
    });
  } catch (error) {
    console.error("Activity log failed", error);
  }
}

/** "Tomato (Bed A)" */
export function cropLabel(c: { name: string; bedLocation?: string | null }) {
  return c.bedLocation ? `${c.name} (${c.bedLocation})` : c.name;
}

/** yyyy-mm-dd in Sri Lanka time, for labels. */
export function dayLabel(d: Date | null | undefined) {
  if (!d) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(d);
}
