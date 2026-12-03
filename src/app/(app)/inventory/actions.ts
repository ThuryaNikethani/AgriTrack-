"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { refreshAlerts } from "@/lib/notifications";
import { parseForm, zDate, zNonNegative, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { getT } from "@/i18n/server";

function revalidateInventory() {
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
}

const itemSchema = z.object({
  name: z.string({ required_error: "Name is required" }).min(1).max(100),
  category: z.enum(["SEED", "SUPPLY", "EQUIPMENT"]),
  unit: z.string({ required_error: "Unit is required" }).min(1).max(20),
  quantity: zNonNegative.default(0),
  reorderLevel: zNonNegative.default(0),
  notes: zOptionalText,
});

export async function createItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(itemSchema, formData);
  if (!parsed.success) return parsed.state;

  await prisma.inventoryItem.create({ data: parsed.data });
  revalidateInventory();
  return { ok: true, message: (await getT()).inventory.messages.added(parsed.data.name) };
}

export async function deleteItem(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  await prisma.inventoryItem.delete({ where: { id } });
  revalidateInventory();
}

const movementSchema = z.object({
  itemId: z.string({ required_error: "Select an item" }).min(1),
  type: z.enum(["IN", "OUT"]),
  date: zDate,
  quantity: zPositive,
  note: zOptionalText,
});

/** Stock in (purchase) or stock out (used / issued). */
export async function recordMovement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(movementSchema, formData);
  if (!parsed.success) return parsed.state;
  const data = parsed.data;

  const t = await getT();
  const item = await prisma.inventoryItem.findUnique({ where: { id: data.itemId } });
  if (!item) return { ok: false, message: t.inventory.messages.notFound };
  if (data.type === "OUT" && data.quantity > item.quantity) {
    return {
      ok: false,
      message: t.inventory.messages.onlyInStock(t.fmt.number(item.quantity), item.unit, item.name),
      errors: { quantity: [t.inventory.messages.notEnough] },
    };
  }

  await prisma.$transaction([
    prisma.inventoryMovement.create({ data }),
    prisma.inventoryItem.update({
      where: { id: data.itemId },
      data: { quantity: data.type === "IN" ? { increment: data.quantity } : { decrement: data.quantity } },
    }),
  ]);

  await refreshAlerts(); // push a low-stock alert right away if needed
  revalidateInventory();
  return { ok: true, message: t.inventory.messages.updated };
}
