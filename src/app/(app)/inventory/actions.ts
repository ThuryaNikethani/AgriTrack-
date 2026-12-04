"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { mayChange } from "@/lib/change-pin";
import { refreshAlerts } from "@/lib/notifications";
import { parseForm, zDate, zNonNegative, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { getT } from "@/i18n/server";
import { audit, dayLabel } from "@/lib/audit";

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

  const item = await prisma.inventoryItem.create({ data: parsed.data });
  await audit({ action: "CREATE", entity: "inventoryItem", entityId: item.id, label: item.name, after: item });
  revalidateInventory();
  return { ok: true, message: (await getT()).inventory.messages.added(parsed.data.name) };
}

export async function deleteItem(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("inventoryItem", id, user.id, formData))) return;
  const item = await prisma.inventoryItem.delete({ where: { id } });
  await audit({ action: "DELETE", entity: "inventoryItem", entityId: id, label: item.name, before: item });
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

  const [movement] = await prisma.$transaction([
    prisma.inventoryMovement.create({ data }),
    prisma.inventoryItem.update({
      where: { id: data.itemId },
      data: { quantity: data.type === "IN" ? { increment: data.quantity } : { decrement: data.quantity } },
    }),
  ]);
  await audit({
    action: "CREATE",
    entity: "inventoryMovement",
    entityId: movement.id,
    label: `${item.name} · ${dayLabel(movement.date)}`,
    after: { ...movement, unit: item.unit },
  });

  await refreshAlerts(); // push a low-stock alert right away if needed
  revalidateInventory();
  return { ok: true, message: t.inventory.messages.updated };
}
