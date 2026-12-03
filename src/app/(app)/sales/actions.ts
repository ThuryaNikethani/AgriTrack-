"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { getCropStock } from "@/lib/sales";
import { parseForm, zDate, zNonNegative, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { getT } from "@/i18n/server";
import { cropName } from "@/lib/vegetables";

const saleSchema = z.object({
  cropId: z.string({ required_error: "Select a crop" }).min(1),
  saleDate: zDate,
  quantity: zPositive,
  quantityUnit: z.enum(["KG", "G"]).default("KG"),
  unitPrice: zNonNegative, // LKR per kg
  customerType: z.enum(["VILLA", "TEA_FACTORY", "EXTERNAL"]),
  customerName: z.string().max(100).optional(),
  notes: zOptionalText,
});

export async function createSale(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(saleSchema, formData);
  if (!parsed.success) return parsed.state;

  const { quantity, quantityUnit, ...data } = parsed.data;
  const quantityKg = quantityUnit === "G" ? quantity / 1000 : quantity;

  const t = await getT();
  const [stock] = await getCropStock({ cropId: data.cropId });
  if (!stock) return { ok: false, message: t.sales.messages.cropNotFound };
  if (quantityKg > stock.availableKg + 1e-9) {
    return {
      ok: false,
      message: t.sales.messages.onlyAvailable(t.fmt.number(stock.availableKg, 3), cropName(stock.name, t.locale)),
      errors: { quantity: [t.sales.messages.moreThanStock] },
    };
  }

  const totalAmount = Math.round(quantityKg * data.unitPrice * 100) / 100;

  await prisma.sale.create({
    data: { ...data, quantityKg, totalAmount },
  });

  revalidatePath("/sales");
  revalidatePath(`/crops/${data.cropId}`);
  revalidatePath("/dashboard");
  return { ok: true, message: t.sales.messages.recorded(t.fmt.currency(totalAmount)) };
}

export async function deleteSale(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const sale = await prisma.sale.delete({ where: { id } });
  revalidatePath("/sales");
  revalidatePath(`/crops/${sale.cropId}`);
  revalidatePath("/dashboard");
}
