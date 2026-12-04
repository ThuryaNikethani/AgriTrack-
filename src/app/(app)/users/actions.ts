"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { parseForm } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { createAdminCode } from "@/lib/reset-codes";
import { getT } from "@/i18n/server";
import { audit } from "@/lib/audit";
import { notifyUserOfDecision } from "@/lib/account-requests";
import { zUsername } from "@/lib/username";

const userSchema = z.object({
  name: z.string({ required_error: "Name is required" }).min(1).max(100),
  username: zUsername,
  // Optional: only used to send a password reset link.
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
  password: z.string({ required_error: "Password is required" }).min(8, "At least 8 characters"),
  role: z.enum(["ADMIN", "STAFF"]),
});

export async function createUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = await parseForm(userSchema, formData);
  if (!parsed.success) return parsed.state;

  const m = (await getT()).users.messages;
  const { username } = parsed.data;
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  if (await prisma.user.findUnique({ where: { username } })) {
    return { ok: false, message: m.exists, errors: { username: [m.inUse] } };
  }
  if (email && (await prisma.user.findUnique({ where: { email } }))) {
    return { ok: false, message: m.emailExists, errors: { email: [m.inUse] } };
  }

  const user = await prisma.user.create({
    data: {
      name: parsed.data.name,
      username,
      email,
      role: parsed.data.role,
      passwordHash: await bcrypt.hash(parsed.data.password, 10),
    },
  });
  await audit({ action: "CREATE", entity: "user", entityId: user.id, label: user.name, after: user });
  revalidatePath("/users");
  return { ok: true, message: m.created(parsed.data.name) };
}

const editSchema = z.object({
  id: z.string().min(1),
  name: z.string({ required_error: "Name is required" }).trim().min(1, "Name is required").max(100),
  username: zUsername,
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
});

/** Changes an account's name, username or email. The user signs in with the new username from then on. */
export async function updateUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = await parseForm(editSchema, formData);
  if (!parsed.success) return parsed.state;

  const m = (await getT()).users.messages;
  const { id, name, username } = parsed.data;
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  const before = await prisma.user.findUnique({ where: { id } });
  if (!before) return { ok: false, message: (await getT()).users.resetCode.notFound };
  if (await prisma.user.findFirst({ where: { username, id: { not: id } }, select: { id: true } })) {
    return { ok: false, message: m.exists, errors: { username: [m.inUse] } };
  }
  if (email && (await prisma.user.findFirst({ where: { email, id: { not: id } }, select: { id: true } }))) {
    return { ok: false, message: m.emailExists, errors: { email: [m.inUse] } };
  }

  const user = await prisma.user.update({ where: { id }, data: { name, username, email } });
  await audit({ action: "UPDATE", entity: "user", entityId: id, label: user.name, before, after: user });
  revalidatePath("/users");
  revalidatePath("/", "layout"); // the name and username in the top menu
  return { ok: true, message: before.username !== username ? m.usernameChanged(user.name, username) : m.updated(user.name) };
}

const resetSchema = z.object({
  id: z.string().min(1),
  password: z.string({ required_error: "Password is required" }).min(8, "At least 8 characters"),
});

export async function resetPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = await parseForm(resetSchema, formData);
  if (!parsed.success) return parsed.state;

  const user = await prisma.user.update({
    where: { id: parsed.data.id },
    data: { passwordHash: await bcrypt.hash(parsed.data.password, 10) },
  });
  // The password itself is never logged, only that an admin set a new one.
  await audit({ action: "UPDATE", entity: "user", entityId: user.id, label: user.name, before: { password: null }, after: { password: "changed" } });
  return { ok: true, message: (await getT()).users.messages.passwordUpdated };
}

export async function toggleActive(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id === admin.id) return; // cannot deactivate yourself
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return;
  const updated = await prisma.user.update({ where: { id }, data: { active: !user.active } });
  await audit({ action: "UPDATE", entity: "user", entityId: id, label: user.name, before: user, after: updated });
  revalidatePath("/users");
}

export async function changeRole(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const role = formData.get("role") === "ADMIN" ? "ADMIN" : "STAFF";
  if (id === admin.id) return; // keep at least the current admin
  const before = await prisma.user.findUnique({ where: { id } });
  const user = await prisma.user.update({ where: { id }, data: { role } });
  await audit({ action: "UPDATE", entity: "user", entityId: id, label: user.name, before, after: user });
  revalidatePath("/users");
}

export async function deleteUser(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id === admin.id) return;
  const user = await prisma.user.delete({ where: { id } });
  await audit({ action: "DELETE", entity: "user", entityId: id, label: user.name, before: user });
  revalidatePath("/users");
}

export type ResetCodeState = { code?: string; error?: string };

/**
 * Creates a one-time code the admin gives to the user (by phone, WhatsApp, ...).
 * The user enters it on the Forgot password page and chooses their own password.
 */
export async function generateResetCode(_prev: ResetCodeState, formData: FormData): Promise<ResetCodeState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, active: true } });
  const rc = (await getT()).users.resetCode;
  if (!user) return { error: rc.notFound };
  if (!user.active) return { error: rc.enableFirst };
  // A fresh code also lifts a lock from earlier wrong codes.
  const target = await prisma.user.update({ where: { id }, data: { resetFailedAttempts: 0, resetLockedUntil: null } });
  await audit({ action: "UPDATE", entity: "user", entityId: id, label: target.name, before: { codeIssued: null }, after: { codeIssued: "created" } });
  return { code: await createAdminCode(id) };
}

const decisionSchema = z.object({
  id: z.string().min(1),
  note: z.string().max(500).optional(),
});

/** "Approve" on an account request. */
export async function approveAccountRequest(formData: FormData) {
  await decideAccountRequest(formData, "approve");
}

/** "Decline" on an account request. */
export async function rejectAccountRequest(formData: FormData) {
  await decideAccountRequest(formData, "reject");
}

/**
 * Approves (disables or deletes the account) or declines a staff member's request.
 * The request is kept, with who decided and when.
 */
async function decideAccountRequest(formData: FormData, decision: "approve" | "reject") {
  const admin = await requireAdmin();
  const parsed = decisionSchema.safeParse({ id: formData.get("id"), note: formData.get("note") ?? undefined });
  if (!parsed.success) return;
  const { id } = parsed.data;
  const note = parsed.data.note?.trim() || null;
  const request = await prisma.accountRequest.findUnique({ where: { id } });
  if (!request || request.status !== "PENDING") return;
  const approve = decision === "approve";
  const target = request.userId ? await prisma.user.findUnique({ where: { id: request.userId } }) : null;
  if (approve && target && target.id === admin.id) return; // never remove yourself this way

  const decided = await prisma.accountRequest.update({
    where: { id },
    data: { status: approve ? "APPROVED" : "REJECTED", decidedAt: new Date(), decidedByName: admin.name ?? admin.email ?? "Admin", adminNote: note },
  });
  await audit({ action: "UPDATE", entity: "accountRequest", entityId: id, label: request.userName, before: request, after: decided });

  if (approve && target) {
    if (request.type === "DELETE") {
      await prisma.user.delete({ where: { id: target.id } });
      await audit({ action: "DELETE", entity: "user", entityId: target.id, label: target.name, before: target });
    } else {
      const updated = await prisma.user.update({ where: { id: target.id }, data: { active: false } });
      await audit({ action: "UPDATE", entity: "user", entityId: target.id, label: target.name, before: target, after: updated });
    }
  } else if (target) {
    await notifyUserOfDecision(target.id, false);
  }
  revalidatePath("/users");
}
