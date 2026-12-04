"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { mayChange, pinDeniedState } from "@/lib/change-pin";
import { getCropStock } from "@/lib/sales";
import { harvestAvailableKg, saleBalance } from "@/lib/customers";
import { parseForm, zDate, zNonNegative, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { getT } from "@/i18n/server";
import { cropName } from "@/lib/vegetables";
import { refreshAlerts } from "@/lib/notifications";
import { audit, dayLabel } from "@/lib/audit";

const saleLabel = (s: { quantityKg: number; customerName: string | null; crop: { name: string } }) =>
  `${s.crop.name} · ${s.customerName ?? ""} · ${s.quantityKg} kg`;
const paymentLabel = (p: { amount: unknown; date: Date }, customerName: string | null) =>
  `${customerName ?? ""} · LKR ${Number(p.amount).toFixed(2)} · ${dayLabel(p.date)}`;

const NEW_CUSTOMER = "new";

async function revalidateSales(sale?: { cropId: string; customerId: string; harvestId: string | null; id?: string }) {
  revalidatePath("/sales");
  revalidatePath("/customers");
  revalidatePath("/dashboard");
  if (sale) {
    revalidatePath(`/crops/${sale.cropId}`);
    revalidatePath(`/customers/${sale.customerId}`);
    if (sale.harvestId) revalidatePath(`/harvests/${sale.harvestId}/record`);
    if (sale.id) revalidatePath(`/sales/${sale.id}`);
  }
  await refreshAlerts(); // unpaid-sale alerts follow sales and payments right away
}

const saleSchema = z.object({
  cropId: z.string({ required_error: "Select a crop" }).min(1),
  harvestId: z.string().optional(),
  customerId: z.string().optional(),
  newCustomerName: z.string().max(100).optional(),
  newCustomerPhone: z.string().max(30).optional(),
  newCustomerType: z.enum(["VILLA", "TEA_FACTORY", "EXTERNAL"]).default("EXTERNAL"),
  saleDate: zDate,
  quantity: zPositive,
  quantityUnit: z.enum(["KG", "G"]).default("KG"),
  unitPrice: zNonNegative, // LKR per kg
  paidNow: zNonNegative.default(0),
  paymentMethod: z.enum(["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"]).default("CASH"),
  notes: zOptionalText,
});

export async function createSale(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(saleSchema, formData);
  if (!parsed.success) return parsed.state;
  const t = await getT();
  const c = t.customers.sale;
  const { quantity, quantityUnit, paidNow, paymentMethod, newCustomerName, newCustomerPhone, newCustomerType, ...data } =
    parsed.data;
  const quantityKg = quantityUnit === "G" ? quantity / 1000 : quantity;
  const totalAmount = Math.round(quantityKg * data.unitPrice * 100) / 100;

  // Customer: an existing one, or a new one typed in the form.
  const isNew = !data.customerId || data.customerId === NEW_CUSTOMER;
  if (isNew && !newCustomerName?.trim()) {
    return { ok: false, message: c.selectCustomerError, errors: { customerId: [c.selectCustomerError] } };
  }

  const [stock] = await getCropStock({ cropId: data.cropId });
  if (!stock) return { ok: false, message: t.sales.messages.cropNotFound };
  if (quantityKg > stock.availableKg + 1e-9) {
    return {
      ok: false,
      message: t.sales.messages.onlyAvailable(t.fmt.number(stock.availableKg, 3), cropName(stock.name, t.locale)),
      errors: { quantity: [t.sales.messages.moreThanStock] },
    };
  }
  const harvestId = data.harvestId || null;
  if (harvestId) {
    const left = await harvestAvailableKg(harvestId);
    if (quantityKg > left + 1e-9) {
      const msg = c.harvestLeft(t.fmt.number(left, 3));
      return { ok: false, message: msg, errors: { quantity: [msg] } };
    }
  }
  if (paidNow > totalAmount + 1e-9) {
    return { ok: false, message: c.paidTooMuch, errors: { paidNow: [c.paidTooMuch] } };
  }

  const { sale, newCustomer } = await prisma.$transaction(async (tx) => {
    const newCustomer = isNew
      ? await tx.customer.create({
          data: { name: newCustomerName!.trim(), phone: newCustomerPhone?.trim() || null, type: newCustomerType },
        })
      : null;
    const customer = newCustomer ?? (await tx.customer.findUniqueOrThrow({ where: { id: data.customerId! } }));
    const sale = await tx.sale.create({
      data: {
        cropId: data.cropId,
        harvestId,
        customerId: customer.id,
        customerType: customer.type,
        customerName: customer.name,
        saleDate: data.saleDate,
        quantityKg,
        unitPrice: data.unitPrice,
        totalAmount,
        notes: data.notes,
        payments: paidNow > 0 ? { create: { date: data.saleDate, amount: paidNow, method: paymentMethod } } : undefined,
      },
      include: { crop: true, payments: true },
    });
    return { sale, newCustomer };
  });

  if (newCustomer) {
    await audit({ action: "CREATE", entity: "customer", entityId: newCustomer.id, label: newCustomer.name, after: newCustomer });
  }
  const { crop, payments, ...saleRow } = sale;
  await audit({ action: "CREATE", entity: "sale", entityId: sale.id, label: saleLabel(sale), after: { ...saleRow, crop: crop.name } });
  for (const pay of payments) {
    await audit({ action: "CREATE", entity: "payment", entityId: pay.id, label: paymentLabel(pay, sale.customerName), after: pay });
  }
  await revalidateSales(sale);
  return { ok: true, message: t.sales.messages.recorded(t.fmt.currency(totalAmount)) };
}

export async function deleteSale(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("sale", id, user.id, formData))) return;
  const { crop, ...sale } = await prisma.sale.delete({ where: { id }, include: { crop: true } });
  await audit({ action: "DELETE", entity: "sale", entityId: id, label: saleLabel({ ...sale, crop }), before: { ...sale, crop: crop.name } });
  await revalidateSales(sale);
}

const paymentSchema = z.object({
  saleId: z.string().min(1),
  date: zDate,
  amount: zPositive,
  method: z.enum(["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"]).default("CASH"),
  note: zOptionalText,
});

/** A payment for one sale (part or all of what is still owed). */
export async function recordSalePayment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(paymentSchema, formData);
  if (!parsed.success) return parsed.state;
  const t = await getT();
  const p = t.customers.payment;
  const sale = await prisma.sale.findUnique({ where: { id: parsed.data.saleId }, include: { payments: true } });
  if (!sale) return { ok: false, message: t.sales.messages.cropNotFound };
  const { balance } = saleBalance(sale);
  if (balance <= 0) return { ok: false, message: p.nothingDue };
  if (parsed.data.amount > balance + 1e-9) {
    const msg = p.tooMuch(t.fmt.currency(balance));
    return { ok: false, message: msg, errors: { amount: [msg] } };
  }
  const payment = await prisma.payment.create({ data: parsed.data });
  await audit({ action: "CREATE", entity: "payment", entityId: payment.id, label: paymentLabel(payment, sale.customerName), after: payment });
  await revalidateSales({ ...sale, id: sale.id });
  return { ok: true, message: p.recorded };
}

export async function deletePayment(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("payment", id, user.id, formData))) return;
  const { sale, ...payment } = await prisma.payment.delete({ where: { id }, include: { sale: true } });
  await audit({ action: "DELETE", entity: "payment", entityId: id, label: paymentLabel(payment, sale.customerName), before: payment });
  await revalidateSales({ ...sale, id: sale.id });
}

const editPaymentSchema = paymentSchema.omit({ saleId: true }).extend({ id: z.string().min(1) });

/** Changes a payment. The sale's payments together cannot be more than the sale's total. */
export async function updatePayment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = await parseForm(editPaymentSchema, formData);
  if (!parsed.success) return parsed.state;
  const { id, ...data } = parsed.data;
  if (!(await mayChange("payment", id, user.id, formData))) return pinDeniedState();
  const t = await getT();
  const p = t.customers.payment;
  const payment = await prisma.payment.findUnique({ where: { id }, include: { sale: { include: { payments: true } } } });
  if (!payment) return { ok: false, message: t.sales.messages.cropNotFound };
  const others = { ...payment.sale, payments: payment.sale.payments.filter((x) => x.id !== id) };
  const { balance: allowed } = saleBalance(others);
  if (data.amount > allowed + 1e-9) {
    const msg = p.tooMuch(t.fmt.currency(allowed));
    return { ok: false, message: msg, errors: { amount: [msg] } };
  }
  const { sale: _sale, ...before } = payment;
  const updated = await prisma.payment.update({ where: { id }, data: { ...data, note: data.note ?? null } });
  await audit({ action: "UPDATE", entity: "payment", entityId: id, label: paymentLabel(updated, payment.sale.customerName), before, after: updated });
  await revalidateSales({ ...payment.sale, id: payment.sale.id });
  return { ok: true, message: p.saved };
}

const editSchema = z.object({
  id: z.string().min(1),
  customerId: z.string({ required_error: "Select a customer" }).min(1),
  harvestId: z.string().optional(),
  saleDate: zDate,
  quantityKg: zPositive,
  unitPrice: zNonNegative,
  notes: zOptionalText,
});

/** Changes a sale (customer, date, harvest, quantity, price, notes). Its payments stay. */
export async function updateSale(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = await parseForm(editSchema, formData);
  if (!parsed.success) return parsed.state;
  const { id, ...data } = parsed.data;
  if (!(await mayChange("sale", id, user.id, formData))) return pinDeniedState();
  const t = await getT();
  const c = t.customers.sale;
  const sale = await prisma.sale.findUnique({ where: { id }, include: { payments: true } });
  if (!sale) return { ok: false, message: t.sales.messages.cropNotFound };

  // Stock, counting this sale's own quantity as available again.
  const [stock] = await getCropStock({ cropId: sale.cropId });
  const cropLeft = (stock?.availableKg ?? 0) + sale.quantityKg;
  if (data.quantityKg > cropLeft + 1e-9) {
    const msg = t.sales.messages.onlyAvailable(t.fmt.number(cropLeft, 3), cropName(stock?.name ?? "", t.locale));
    return { ok: false, message: msg, errors: { quantityKg: [msg] } };
  }
  const harvestId = data.harvestId || null;
  if (harvestId) {
    const left = await harvestAvailableKg(harvestId, id);
    if (data.quantityKg > left + 1e-9) {
      const msg = c.harvestLeft(t.fmt.number(left, 3));
      return { ok: false, message: msg, errors: { quantityKg: [msg] } };
    }
  }
  const totalAmount = Math.round(data.quantityKg * data.unitPrice * 100) / 100;
  const { paid } = saleBalance(sale);
  if (totalAmount + 1e-9 < paid) {
    const msg = c.belowPaid(t.fmt.currency(paid));
    return { ok: false, message: msg, errors: { unitPrice: [msg] } };
  }

  const customer = await prisma.customer.findUniqueOrThrow({ where: { id: data.customerId } });
  const { payments: _payments, ...beforeSale } = sale;
  const { crop: saleCrop, ...updated } = await prisma.sale.update({
    where: { id },
    data: {
      customerId: customer.id,
      customerType: customer.type,
      customerName: customer.name,
      harvestId,
      saleDate: data.saleDate,
      quantityKg: data.quantityKg,
      unitPrice: data.unitPrice,
      totalAmount,
      notes: data.notes ?? null,
    },
    include: { crop: true },
  });
  await audit({ action: "UPDATE", entity: "sale", entityId: id, label: saleLabel({ ...updated, crop: saleCrop }), before: beforeSale, after: updated });
  await revalidateSales({ ...updated, id });
  // The previous customer / harvest pages change too.
  revalidatePath(`/customers/${sale.customerId}`);
  if (sale.harvestId) revalidatePath(`/harvests/${sale.harvestId}/record`);
  return { ok: true, message: c.saved };
}

/** Deletes a sale from its own page, then goes back to the sales list. */
export async function deleteSaleAndReturn(formData: FormData) {
  await deleteSale(formData);
  redirect("/sales");
}
