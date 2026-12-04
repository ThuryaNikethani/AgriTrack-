"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { mayChange, pinDeniedState } from "@/lib/change-pin";
import { refreshAlerts } from "@/lib/notifications";
import { parseForm, zDate, zNonNegative, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { getT } from "@/i18n/server";
import { audit, cropLabel, dayLabel } from "@/lib/audit";

function revalidateFertilizerPages(id?: string) {
  revalidatePath("/fertilizers");
  if (id) revalidatePath(`/fertilizers/${id}`);
  revalidatePath("/crops", "layout");
  revalidatePath("/dashboard");
}

const fertilizerSchema = z.object({
  name: z.string({ required_error: "Name is required" }).min(1).max(100),
  type: z.enum(["ORGANIC", "CHEMICAL"]),
  unit: z.string().min(1).max(20).default("kg"),
  currentStock: zNonNegative.default(0),
  reorderLevel: zNonNegative.default(0),
  supplier: z.string().max(100).optional(),
  notes: zOptionalText,
});

export async function createFertilizer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(fertilizerSchema, formData);
  if (!parsed.success) return parsed.state;

  const fertilizer = await prisma.fertilizer.create({ data: parsed.data });
  await audit({ action: "CREATE", entity: "fertilizer", entityId: fertilizer.id, label: fertilizer.name, after: fertilizer });
  revalidateFertilizerPages();
  redirect(`/fertilizers/${fertilizer.id}`);
}

export async function updateFertilizer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("fertilizer", id, user.id, formData))) return pinDeniedState();
  // Stock is changed only through usage / restock records, so it is not editable here.
  const parsed = await parseForm(fertilizerSchema.omit({ currentStock: true }), formData);
  if (!parsed.success) return parsed.state;

  const before = await prisma.fertilizer.findUnique({ where: { id } });
  const fertilizer = await prisma.fertilizer.update({ where: { id }, data: parsed.data });
  await audit({ action: "UPDATE", entity: "fertilizer", entityId: id, label: fertilizer.name, before, after: fertilizer });
  revalidateFertilizerPages(id);
  return { ok: true, message: (await getT()).fertilizers.messages.updated };
}

export async function deleteFertilizer(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("fertilizer", id, user.id, formData))) return;
  const fertilizer = await prisma.fertilizer.delete({ where: { id } });
  await audit({ action: "DELETE", entity: "fertilizer", entityId: id, label: fertilizer.name, before: fertilizer });
  revalidateFertilizerPages();
  redirect("/fertilizers");
}

// Usage ----------------------------------------------------------------------

const usageSchema = z.object({
  fertilizerId: z.string().min(1),
  cropId: z.string({ required_error: "Select a crop" }).min(1),
  date: zDate,
  quantity: zPositive,
  notes: zOptionalText,
});

export async function recordUsage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(usageSchema, formData);
  if (!parsed.success) return parsed.state;
  const data = parsed.data;

  const t = await getT();
  const fertilizer = await prisma.fertilizer.findUnique({ where: { id: data.fertilizerId } });
  if (!fertilizer) return { ok: false, message: t.fertilizers.messages.notFound };
  if (data.quantity > fertilizer.currentStock) {
    return {
      ok: false,
      message: t.fertilizers.messages.onlyInStock(t.fmt.number(fertilizer.currentStock), fertilizer.unit),
      errors: { quantity: [t.fertilizers.messages.notEnough] },
    };
  }

  const [usage] = await prisma.$transaction([
    prisma.fertilizerUsage.create({ data, include: { crop: true } }),
    prisma.fertilizer.update({
      where: { id: data.fertilizerId },
      data: { currentStock: { decrement: data.quantity } },
    }),
  ]);
  const { crop, ...usageRow } = usage;
  await audit({
    action: "CREATE",
    entity: "fertilizerUsage",
    entityId: usage.id,
    label: `${fertilizer.name} → ${cropLabel(crop)} · ${dayLabel(usage.date)}`,
    after: { ...usageRow, unit: fertilizer.unit },
  });

  await refreshAlerts(); // push a low-stock alert right away if needed
  revalidateFertilizerPages(data.fertilizerId);
  return { ok: true, message: t.fertilizers.messages.usageRecorded };
}

export async function deleteUsage(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("fertilizerUsage", id, user.id, formData))) return;
  const found = await prisma.fertilizerUsage.findUnique({ where: { id }, include: { crop: true, fertilizer: true } });
  if (!found) return;
  const { crop, fertilizer, ...usage } = found;

  await prisma.$transaction([
    prisma.fertilizerUsage.delete({ where: { id } }),
    prisma.fertilizer.update({
      where: { id: usage.fertilizerId },
      data: { currentStock: { increment: usage.quantity } },
    }),
  ]);
  await audit({
    action: "DELETE",
    entity: "fertilizerUsage",
    entityId: id,
    label: `${fertilizer.name} → ${cropLabel(crop)} · ${dayLabel(usage.date)}`,
    before: { ...usage, unit: fertilizer.unit },
  });
  revalidateFertilizerPages(usage.fertilizerId);
}

// Purchases (restock) --------------------------------------------------------

const purchaseSchema = z.object({
  fertilizerId: z.string().min(1),
  date: zDate,
  quantity: zPositive,
  totalCost: zNonNegative,
});

/** Restocks a fertilizer and records the cost as a FERTILIZER expense. */
export async function recordPurchase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(purchaseSchema, formData);
  if (!parsed.success) return parsed.state;
  const data = parsed.data;

  const t = await getT();
  const fertilizer = await prisma.fertilizer.findUnique({ where: { id: data.fertilizerId } });
  if (!fertilizer) return { ok: false, message: t.fertilizers.messages.notFound };

  const purchase = await prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        date: data.date,
        category: "FERTILIZER",
        description: `${fertilizer.name} - ${data.quantity} ${fertilizer.unit}`,
        amount: data.totalCost,
      },
    });
    const created = await tx.fertilizerPurchase.create({
      data: { ...data, expenseId: expense.id },
    });
    await tx.fertilizer.update({
      where: { id: data.fertilizerId },
      data: { currentStock: { increment: data.quantity } },
    });
    return created;
  });
  await audit({
    action: "CREATE",
    entity: "fertilizerPurchase",
    entityId: purchase.id,
    label: `${fertilizer.name} · ${dayLabel(purchase.date)}`,
    after: { ...purchase, unit: fertilizer.unit },
  });

  revalidateFertilizerPages(data.fertilizerId);
  revalidatePath("/expenses");
  return { ok: true, message: t.fertilizers.messages.stockAdded };
}

export async function deletePurchase(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("fertilizerPurchase", id, user.id, formData))) return;
  const found = await prisma.fertilizerPurchase.findUnique({ where: { id }, include: { fertilizer: true } });
  if (!found) return;
  const { fertilizer, ...purchase } = found;

  await prisma.$transaction(async (tx) => {
    await tx.fertilizerPurchase.delete({ where: { id } });
    if (purchase.expenseId) await tx.expense.deleteMany({ where: { id: purchase.expenseId } });
    await tx.fertilizer.update({
      where: { id: purchase.fertilizerId },
      data: { currentStock: { decrement: purchase.quantity } },
    });
  });
  await audit({
    action: "DELETE",
    entity: "fertilizerPurchase",
    entityId: id,
    label: `${fertilizer.name} · ${dayLabel(purchase.date)}`,
    before: { ...purchase, unit: fertilizer.unit },
  });

  revalidateFertilizerPages(purchase.fertilizerId);
  revalidatePath("/expenses");
}
