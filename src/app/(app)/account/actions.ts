"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { parseForm } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { createRecoveryCodes } from "@/lib/reset-codes";
import { getT } from "@/i18n/server";
import { audit } from "@/lib/audit";
import { notifyAdminsOfRequest } from "@/lib/account-requests";

const changeSchema = z
  .object({
    currentPassword: z.string({ required_error: "Enter your current password" }).min(1),
    newPassword: z.string({ required_error: "Enter a new password" }).min(8, "At least 8 characters"),
    confirmPassword: z.string({ required_error: "Confirm the new password" }),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: "Choose a password different from the current one",
    path: ["newPassword"],
  });

export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const sessionUser = await requireUser();
  const parsed = await parseForm(changeSchema, formData);
  if (!parsed.success) return parsed.state;

  const c = (await getT()).account.changePassword;
  const user = await prisma.user.findUnique({ where: { id: sessionUser.id } });
  if (!user) return { ok: false, message: c.notFound };

  const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
  if (!valid) {
    return { ok: false, message: c.incorrect, errors: { currentPassword: [c.incorrectField] } };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(parsed.data.newPassword, 10) },
  });
  return { ok: true, message: c.changed };
}

export type RecoveryCodesState = { codes?: string[]; error?: string };

/** Creates a new set of recovery codes (after checking the password). Earlier codes stop working. */
export async function generateRecoveryCodes(_prev: RecoveryCodesState, formData: FormData): Promise<RecoveryCodesState> {
  const sessionUser = await requireUser();
  const password = String(formData.get("password") ?? "");
  const user = await prisma.user.findUnique({ where: { id: sessionUser.id } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return { error: (await getT()).account.recovery.wrongPassword };
  }
  const codes = await createRecoveryCodes(user.id);
  revalidatePath("/account");
  return { codes };
}

const accountRequestSchema = z.object({
  type: z.enum(["DISABLE", "DELETE"], { required_error: "Choose disable or delete" }),
  reason: z.string({ required_error: "Enter the reason" }).trim().min(5, "Write a little more about the reason").max(500),
});

/** A staff member asks an admin to disable or delete their account. */
export async function requestAccountClosure(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const sessionUser = await requireUser();
  const r = (await getT()).requests;
  if (sessionUser.role === "ADMIN") return { ok: false, message: r.adminsCannot };
  const parsed = await parseForm(accountRequestSchema, formData);
  if (!parsed.success) return parsed.state;
  if (await prisma.accountRequest.findFirst({ where: { userId: sessionUser.id, status: "PENDING" } })) {
    return { ok: false, message: r.alreadyPending };
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id }, select: { name: true } });
  const request = await prisma.accountRequest.create({
    data: { userId: sessionUser.id, userName: user.name, type: parsed.data.type, reason: parsed.data.reason },
  });
  await audit({ action: "CREATE", entity: "accountRequest", entityId: request.id, label: user.name, after: request });
  await notifyAdminsOfRequest(user.name, request.type);
  revalidatePath("/account");
  revalidatePath("/users");
  return { ok: true, message: r.sent };
}

/** The staff member takes back their own waiting request. */
export async function cancelAccountRequest(formData: FormData) {
  const sessionUser = await requireUser();
  const id = String(formData.get("id") ?? "");
  const before = await prisma.accountRequest.findFirst({ where: { id, userId: sessionUser.id, status: "PENDING" } });
  if (!before) return;
  const after = await prisma.accountRequest.update({ where: { id }, data: { status: "CANCELLED", decidedAt: new Date() } });
  await audit({ action: "UPDATE", entity: "accountRequest", entityId: id, label: before.userName, before, after });
  revalidatePath("/account");
  revalidatePath("/users");
}
