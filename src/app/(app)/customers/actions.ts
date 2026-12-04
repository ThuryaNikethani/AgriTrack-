"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { mayChange, pinDeniedState } from "@/lib/change-pin";
import { allocateCustomerPayment, getCustomerSummaries } from "@/lib/customers";
import { parseForm, zDate, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { getT } from "@/i18n/server";
import { refreshAlerts } from "@/lib/notifications";
import { audit } from "@/lib/audit";

const customerSchema = z.object({
  name: z.string({ required_error: "Name is required" }).min(1).max(100),
  type: z.enum(["VILLA", "TEA_FACTORY", "EXTERNAL"]).default("EXTERNAL"),
  phone: z.string().max(30).optional(),
  notes: zOptionalText,
  active: z.literal("on").optional(),
});

function revalidateCustomers(id?: string) {
  revalidatePath("/customers");
  revalidatePath("/sales");
  if (id) revalidatePath(`/customers/${id}`);
}

export async function createCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(customerSchema, formData);
  if (!parsed.success) return parsed.state;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { active: _active, ...data } = parsed.data;
  const customer = await prisma.customer.create({ data: { ...data, phone: data.phone || null } });
  await audit({ action: "CREATE", entity: "customer", entityId: customer.id, label: customer.name, after: customer });
  revalidateCustomers();
  redirect(`/customers/${customer.id}`);
}

export async function updateCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("customer", id, user.id, formData))) return pinDeniedState();
  const parsed = await parseForm(customerSchema, formData);
  if (!parsed.success) return parsed.state;
  const { active, ...data } = parsed.data;
  const before = await prisma.customer.findUnique({ where: { id } });
  const customer = await prisma.customer.update({ where: { id }, data: { ...data, phone: data.phone || null, active: active === "on" } });
  await audit({ action: "UPDATE", entity: "customer", entityId: id, label: customer.name, before, after: customer });
  // Keep the copied name / type on the customer's sales up to date.
  await prisma.sale.updateMany({ where: { customerId: id }, data: { customerName: data.name, customerType: data.type } });
  revalidateCustomers(id);
  return { ok: true, message: (await getT()).customers.form.saved };
}

/** Deletes a customer with no purchases; one with purchases is made inactive instead. */
export async function deleteCustomer(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("customer", id, user.id, formData))) return;
  const sales = await prisma.sale.count({ where: { customerId: id } });
  if (sales > 0) {
    const before = await prisma.customer.findUnique({ where: { id } });
    const customer = await prisma.customer.update({ where: { id }, data: { active: false } });
    await audit({ action: "UPDATE", entity: "customer", entityId: id, label: customer.name, before, after: customer });
  } else {
    const customer = await prisma.customer.delete({ where: { id } });
    await audit({ action: "DELETE", entity: "customer", entityId: id, label: customer.name, before: customer });
  }
  revalidateCustomers(id);
  redirect("/customers");
}

const paymentSchema = z.object({
  customerId: z.string().min(1),
  date: zDate,
  amount: zPositive,
  method: z.enum(["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"]).default("CASH"),
  note: zOptionalText,
});

/** A payment from a customer, used for their oldest unpaid purchases first. */
export async function recordCustomerPayment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(paymentSchema, formData);
  if (!parsed.success) return parsed.state;
  const t = await getT();
  const p = t.customers.payment;
  const [summary] = await getCustomerSummaries({ id: parsed.data.customerId });
  if (!summary || summary.balance <= 0) return { ok: false, message: p.nothingDue };
  const left = await allocateCustomerPayment(parsed.data);
  if (left > 0) {
    const msg = p.tooMuch(t.fmt.currency(summary.balance));
    return { ok: false, message: msg, errors: { amount: [msg] } };
  }
  revalidateCustomers(parsed.data.customerId);
  revalidatePath("/dashboard");
  await refreshAlerts();
  return { ok: true, message: p.recorded };
}
