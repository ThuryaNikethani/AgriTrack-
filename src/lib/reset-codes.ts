import { createHash, randomInt } from "crypto";
import bcrypt from "bcryptjs";
import type { ResetCodeKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isPushConfigured, sendPush } from "@/lib/push";
import { dictionaries } from "@/i18n/dictionaries";
import { isLocale } from "@/i18n/config";
import { normalizeUsername } from "@/lib/username";

/**
 * Password reset without email. A user resets their password with one of:
 *  - PHONE:    a 6-digit code pushed to their phone (valid 10 minutes)
 *  - ADMIN:    a 6-digit code an admin created for them (valid 24 hours)
 *  - RECOVERY: one of their printed recovery codes (no expiry)
 * Every code works once. After MAX_FAILED_ATTEMPTS wrong codes, resets are
 * blocked for LOCK_MINUTES.
 */
export const PHONE_CODE_MINUTES = 10;
export const ADMIN_CODE_HOURS = 24;
export const RECOVERY_CODE_COUNT = 8;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
/** A new phone code is not sent if one was sent less than a minute ago. */
const PHONE_RESEND_SECONDS = 60;

/** Strips spaces and dashes and ignores case, so "abcd-efgh" matches "ABCDEFGH". */
export const normalizeCode = (code: string) => code.replace(/[\s-]/g, "").toUpperCase();

/** Hash tied to the user and the app secret, so codes cannot be reused across accounts. */
function hashCode(userId: string, code: string) {
  return createHash("sha256")
    .update(`${userId}:${normalizeCode(code)}:${process.env.AUTH_SECRET ?? ""}`)
    .digest("hex");
}

const sixDigits = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

// No 0/O or 1/I/L, so printed codes are easy to read.
const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function recoveryCode() {
  const chars = Array.from({ length: 10 }, () => RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)]);
  return `${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
}

async function createCode(userId: string, kind: ResetCodeKind, code: string, expiresAt: Date | null) {
  await prisma.resetCode.create({ data: { userId, kind, codeHash: hashCode(userId, code), expiresAt } });
}

/**
 * Sends a 6-digit code to the user's phones. Returns false when the user has no
 * phone with notifications turned on (or one was sent less than a minute ago).
 */
export async function sendPhoneCode(userId: string): Promise<boolean> {
  if (!isPushConfigured()) return false;
  const phones = await prisma.pushSubscription.count({ where: { userId } });
  if (phones === 0) return false;

  const recent = await prisma.resetCode.findFirst({
    where: { userId, kind: "PHONE", usedAt: null, createdAt: { gt: new Date(Date.now() - PHONE_RESEND_SECONDS * 1000) } },
  });
  if (recent) return true; // the code sent a moment ago is still valid

  // Only the newest phone code works.
  await prisma.resetCode.deleteMany({ where: { userId, kind: "PHONE", usedAt: null } });
  const code = sixDigits();
  await createCode(userId, "PHONE", code, new Date(Date.now() + PHONE_CODE_MINUTES * 60_000));
  const owner = await prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
  const f = dictionaries[isLocale(owner?.locale) ? owner.locale : "en"].auth.forgot;
  const { sent } = await sendPush(
    {
      title: f.pushTitle(code),
      body: f.pushBody(code, PHONE_CODE_MINUTES),
      url: "/forgot-password",
      tag: "agritrack-reset-code",
    },
    { userId },
  );
  return sent > 0;
}

/** Creates a 6-digit code an admin gives to the user. Replaces any earlier admin code. */
export async function createAdminCode(userId: string): Promise<string> {
  await prisma.resetCode.deleteMany({ where: { userId, kind: "ADMIN", usedAt: null } });
  const code = sixDigits();
  await createCode(userId, "ADMIN", code, new Date(Date.now() + ADMIN_CODE_HOURS * 3_600_000));
  return code;
}

/** Creates a new set of recovery codes. Earlier unused recovery codes stop working. */
export async function createRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, recoveryCode);
  await prisma.$transaction([
    prisma.resetCode.deleteMany({ where: { userId, kind: "RECOVERY" } }),
    prisma.resetCode.createMany({
      data: codes.map((c) => ({ userId, kind: "RECOVERY" as const, codeHash: hashCode(userId, c), expiresAt: null })),
    }),
  ]);
  return codes;
}

export async function countRecoveryCodes(userId: string) {
  return prisma.resetCode.count({ where: { userId, kind: "RECOVERY", usedAt: null } });
}

export type CodeResetResult = { ok: true } | { ok: false; reason: "invalid" | "locked"; minutes?: number };

/**
 * Checks the code for this username and, if it is valid, sets the new password.
 * Wrong codes count towards a temporary lock.
 */
export async function resetPasswordWithCode(username: string, code: string, newPassword: string): Promise<CodeResetResult> {
  const user = await prisma.user.findUnique({ where: { username: normalizeUsername(username) } });
  if (!user || !user.active) return { ok: false, reason: "invalid" };

  const now = new Date();
  if (user.resetLockedUntil && user.resetLockedUntil > now) {
    return { ok: false, reason: "locked", minutes: Math.ceil((user.resetLockedUntil.getTime() - now.getTime()) / 60_000) };
  }

  const match = await prisma.resetCode.findFirst({
    where: {
      userId: user.id,
      codeHash: hashCode(user.id, code),
      usedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
  });

  if (!match) {
    const failed = user.resetFailedAttempts + 1;
    const lock = failed >= MAX_FAILED_ATTEMPTS;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetFailedAttempts: lock ? 0 : failed,
        resetLockedUntil: lock ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : undefined,
      },
    });
    return lock ? { ok: false, reason: "locked", minutes: LOCK_MINUTES } : { ok: false, reason: "invalid" };
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 10), resetFailedAttempts: 0, resetLockedUntil: null },
    }),
    prisma.resetCode.update({ where: { id: match.id }, data: { usedAt: now } }),
    // Other short-lived codes stop working once the password is changed. Recovery codes stay.
    prisma.resetCode.deleteMany({ where: { userId: user.id, usedAt: null, kind: { in: ["PHONE", "ADMIN"] } } }),
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
  ]);
  return { ok: true };
}
