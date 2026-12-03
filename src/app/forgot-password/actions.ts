"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseForm } from "@/lib/forms";
import { isEmailConfigured, sendMail } from "@/lib/email";
import { createResetToken, findValidToken } from "@/lib/password-reset";
import { PHONE_CODE_MINUTES, resetPasswordWithCode, sendPhoneCode } from "@/lib/reset-codes";
import { getT } from "@/i18n/server";
import type { ActionState } from "@/components/form-helpers";

async function baseUrl() {
  if (process.env.AUTH_URL) return process.env.AUTH_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// The same message is shown whether or not the e-mail exists, so accounts cannot be discovered.

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = await parseForm(z.object({ email: z.string({ required_error: "Enter your email" }).email("Enter a valid email") }), formData);
  if (!parsed.success) return parsed.state;

  const t = await getT();
  if (!isEmailConfigured()) {
    return { ok: false, message: t.auth.forgot.emailNotSetUp };
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (user?.active) {
    const token = await createResetToken(user.id);
    if (token) {
      const link = `${await baseUrl()}/reset-password?token=${token}`;
      await sendMail({
        to: user.email,
        subject: "AgriTrack - reset your password",
        text:
          `Hello ${user.name},\n\n` +
          `We received a request to reset your AgriTrack password.\n` +
          `Open this link to choose a new password (valid for 1 hour):\n\n${link}\n\n` +
          `If you did not ask for this, you can ignore this email - your password will not change.\n\n` +
          `Athukorala Group (Pvt) Ltd - AgriTrack`,
      });
    }
  }
  return { ok: true, message: t.auth.forgot.linkSent };
}

const emailSchema = z.object({ email: z.string({ required_error: "Enter your email" }).email("Enter a valid email") });

/** Sends a 6-digit code to the phone(s) where this user turned on AgriTrack notifications. */
export async function requestPhoneCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = await parseForm(emailSchema, formData);
  if (!parsed.success) return parsed.state;

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (user?.active) await sendPhoneCode(user.id);

  // Same answer either way, so accounts cannot be discovered.
  return { ok: true, message: (await getT()).auth.forgot.codeSent(PHONE_CODE_MINUTES) };
}

const codeResetSchema = z
  .object({
    email: z.string({ required_error: "Enter your email" }).email("Enter a valid email"),
    code: z.string({ required_error: "Enter the code" }).min(6, "Enter the full code").max(20),
    newPassword: z.string({ required_error: "Enter a new password" }).min(8, "At least 8 characters"),
    confirmPassword: z.string({ required_error: "Confirm the new password" }),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

/** Resets the password with a phone code, a code from the admin, or a recovery code. */
export async function resetPasswordWithCodeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = await parseForm(codeResetSchema, formData);
  if (!parsed.success) return parsed.state;

  const result = await resetPasswordWithCode(parsed.data.email, parsed.data.code, parsed.data.newPassword);
  if (!result.ok) {
    const f = (await getT()).auth.forgot;
    return result.reason === "locked"
      ? { ok: false, message: f.locked(result.minutes ?? 15) }
      : { ok: false, message: f.wrongCode, errors: { code: [f.checkCode] } };
  }
  redirect("/login?reset=1");
}

const resetSchema = z
  .object({
    token: z.string().min(1),
    newPassword: z.string({ required_error: "Enter a new password" }).min(8, "At least 8 characters"),
    confirmPassword: z.string({ required_error: "Confirm the new password" }),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

export async function resetPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = await parseForm(resetSchema, formData);
  if (!parsed.success) return parsed.state;

  const record = await findValidToken(parsed.data.token);
  if (!record) {
    return { ok: false, message: (await getT()).auth.reset.invalid };
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: await bcrypt.hash(parsed.data.newPassword, 10) },
    }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.deleteMany({ where: { userId: record.userId, usedAt: null } }),
  ]);

  redirect("/login?reset=1");
}
