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
import type { ActionState } from "@/components/form-helpers";

async function baseUrl() {
  if (process.env.AUTH_URL) return process.env.AUTH_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// The same message is shown whether or not the e-mail exists, so accounts cannot be discovered.
const SENT_MESSAGE =
  "If an account exists for that email, a password reset link has been sent. The link is valid for 1 hour.";

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = await parseForm(z.object({ email: z.string({ required_error: "Enter your email" }).email("Enter a valid email") }), formData);
  if (!parsed.success) return parsed.state;

  if (!isEmailConfigured()) {
    return {
      ok: false,
      message: "Password reset by email is not set up yet. Please ask your AgriTrack administrator to reset your password.",
    };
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
  return { ok: true, message: SENT_MESSAGE };
}

const emailSchema = z.object({ email: z.string({ required_error: "Enter your email" }).email("Enter a valid email") });

/** Sends a 6-digit code to the phone(s) where this user turned on AgriTrack notifications. */
export async function requestPhoneCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = await parseForm(emailSchema, formData);
  if (!parsed.success) return parsed.state;

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (user?.active) await sendPhoneCode(user.id);

  // Same answer either way, so accounts cannot be discovered.
  return {
    ok: true,
    message: `If this account has a phone with AgriTrack notifications turned on, a 6-digit code has been sent to it. The code is valid for ${PHONE_CODE_MINUTES} minutes.`,
  };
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
    return result.reason === "locked"
      ? { ok: false, message: `Too many wrong codes. Please try again in ${result.minutes} minute(s).` }
      : { ok: false, message: "The email or code is wrong, or the code has expired.", errors: { code: ["Check the code"] } };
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
    return { ok: false, message: "This reset link is invalid or has expired. Please request a new one." };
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
