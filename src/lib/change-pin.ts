import { createHmac, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import type { AuditEntity } from "@/lib/audit";

/**
 * Records that were already entered can only be changed or deleted by the
 * person who entered them, or by someone who gives the change PIN. The PIN is
 * set once with `npm run pin:set` and cannot be changed from the app.
 */

/** The kinds of records the PIN protects. */
export const PIN_ENTITIES = [
  "batch",
  "crop",
  "harvest",
  "harvestPhoto",
  "fertilizer",
  "fertilizerUsage",
  "fertilizerPurchase",
  "inventoryItem",
  "sale",
  "payment",
  "customer",
  "expense",
] as const satisfies readonly AuditEntity[];
export type PinEntity = (typeof PIN_ENTITIES)[number];

export const PIN_SETTING_KEY = "changePinHash";
export const PIN_MAX_TRIES = 5;
export const PIN_LOCK_MINUTES = 15;
/** How long a PIN that was given stays good for the same record. */
const PASS_MINUTES = 10;

export function isPinEntity(v: unknown): v is PinEntity {
  return typeof v === "string" && (PIN_ENTITIES as readonly string[]).includes(v);
}

type Owner = { id: string | null; name: string } | null;

/** Who first entered a record, from the activity log (null when not known). */
export async function enteredBy(entity: PinEntity, id: string): Promise<Owner> {
  const first = (where: object) =>
    prisma.auditLog.findFirst({ where, orderBy: { createdAt: "asc" }, select: { userId: true, userName: true } });
  let row: { userId: string | null; userName: string } | null = null;

  if (entity === "harvest") {
    const harvest = await prisma.harvest.findUnique({ where: { id }, select: { actualQuantityKg: true, cropId: true } });
    if (!harvest) return null;
    if (harvest.actualQuantityKg != null) {
      // A recorded harvest belongs to whoever first recorded its weight.
      const updates = await prisma.auditLog.findMany({
        where: { entity, entityId: id, action: "UPDATE" },
        orderBy: { createdAt: "asc" },
        select: { userId: true, userName: true, changes: true },
      });
      row =
        updates.find((u) => {
          const c = u.changes as Record<string, { from?: unknown }> | null;
          return c?.actualQuantityKg && c.actualQuantityKg.from == null;
        }) ?? null;
    }
    // A planned harvest belongs to whoever planned it; ones planned by the system, to the crop's owner.
    row ??= (await first({ entity, entityId: id, action: "CREATE" })) ?? (await first({ entity: "crop", entityId: harvest.cropId, action: "CREATE" }));
  } else if (entity === "harvestPhoto") {
    const photo = await prisma.harvestPhoto.findUnique({ where: { id }, select: { harvestId: true, createdAt: true } });
    if (!photo) return null;
    // Photos are logged against their harvest, just after they are saved.
    row = await first({
      entity,
      entityId: photo.harvestId,
      action: "CREATE",
      createdAt: { gte: new Date(photo.createdAt.getTime() - 60_000), lte: new Date(photo.createdAt.getTime() + 5 * 60_000) },
    });
  } else {
    row = await first({ entity, entityId: id, action: "CREATE" });
  }
  return row ? { id: row.userId, name: row.userName } : null;
}

/** Whether this user needs the PIN to change the record; with the name of who entered it. */
export async function pinNeeded(entity: PinEntity, id: string, userId: string) {
  const owner = await enteredBy(entity, id);
  return { needed: !owner?.id || owner.id !== userId, ownerName: owner?.name ?? null };
}

export async function pinIsSet() {
  return !!(await prisma.appSetting.findUnique({ where: { key: PIN_SETTING_KEY }, select: { key: true } }));
}

export type PinCheck = { ok: true } | { ok: false; reason: "notSet" | "locked" | "wrong"; minutes?: number; triesLeft?: number };

/** Checks a PIN. Too many wrong tries block this user from trying for a while. */
export async function checkPin(userId: string, pin: string): Promise<PinCheck> {
  const [setting, user] = await Promise.all([
    prisma.appSetting.findUnique({ where: { key: PIN_SETTING_KEY } }),
    prisma.user.findUnique({ where: { id: userId }, select: { pinFailedAttempts: true, pinLockedUntil: true } }),
  ]);
  if (!setting) return { ok: false, reason: "notSet" };
  if (!user) return { ok: false, reason: "wrong", triesLeft: 0 };
  const now = Date.now();
  if (user.pinLockedUntil && user.pinLockedUntil.getTime() > now) {
    return { ok: false, reason: "locked", minutes: Math.ceil((user.pinLockedUntil.getTime() - now) / 60_000) };
  }
  if (/^\d{4}$/.test(pin) && (await bcrypt.compare(pin, setting.value))) {
    if (user.pinFailedAttempts > 0 || user.pinLockedUntil) {
      await prisma.user.update({ where: { id: userId }, data: { pinFailedAttempts: 0, pinLockedUntil: null } });
    }
    return { ok: true };
  }
  // A lock that has run out starts the count again.
  const failed = (user.pinLockedUntil ? 0 : user.pinFailedAttempts) + 1;
  if (failed >= PIN_MAX_TRIES) {
    await prisma.user.update({
      where: { id: userId },
      data: { pinFailedAttempts: 0, pinLockedUntil: new Date(now + PIN_LOCK_MINUTES * 60_000) },
    });
    return { ok: false, reason: "locked", minutes: PIN_LOCK_MINUTES };
  }
  await prisma.user.update({ where: { id: userId }, data: { pinFailedAttempts: failed, pinLockedUntil: null } });
  return { ok: false, reason: "wrong", triesLeft: PIN_MAX_TRIES - failed };
}

function sign(text: string) {
  return createHmac("sha256", `change-pin:${process.env.AUTH_SECRET ?? ""}`).update(text).digest("base64url");
}

/** A short-lived pass, given after the right PIN, that lets this user change this one record. */
export function makePinPass(userId: string, entity: PinEntity, id: string) {
  const expires = Date.now() + PASS_MINUTES * 60_000;
  return `${expires}.${sign(`${userId}:${entity}:${id}:${expires}`)}`;
}

export function pinPassValid(pass: string, userId: string, entity: PinEntity, id: string) {
  const [expires, mac] = pass.split(".");
  if (!expires || !mac || Number(expires) < Date.now()) return false;
  const want = Buffer.from(sign(`${userId}:${entity}:${id}:${expires}`));
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

/**
 * Server-side check for an edit or delete: true when the user entered the
 * record, or sent a valid pass from the PIN dialog.
 */
export async function mayChange(entity: PinEntity, id: string, userId: string, formData: FormData) {
  const pass = formData.get("pinPass");
  if (typeof pass === "string" && pass && pinPassValid(pass, userId, entity, id)) return true;
  return !(await pinNeeded(entity, id, userId)).needed;
}

/** The form message shown when a change is refused for want of the PIN. */
export async function pinDeniedState() {
  const { getT } = await import("@/i18n/server");
  return { ok: false, message: (await getT()).pin.denied };
}
