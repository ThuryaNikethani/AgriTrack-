import type { PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/utils";
import { audit, dayLabel } from "@/lib/audit";

export type PaymentStatus = "PAID" | "PARTLY_PAID" | "UNPAID";

const round = (n: number) => Math.round(n * 100) / 100;

/** Paid so far, still to pay and the status of one sale. */
export function saleBalance(sale: { totalAmount: unknown; payments: { amount: unknown }[] }) {
  const total = toNumber(sale.totalAmount);
  const paid = round(sale.payments.reduce((s, p) => s + toNumber(p.amount), 0));
  const balance = round(Math.max(0, total - paid));
  const status: PaymentStatus = balance <= 0 ? "PAID" : paid > 0 ? "PARTLY_PAID" : "UNPAID";
  return { total, paid, balance, status };
}

export const paymentStatusVariant = { PAID: "success", PARTLY_PAID: "warning", UNPAID: "danger" } as const;

/** Every customer with what they bought, paid and still owe. */
export async function getCustomerSummaries(where: Prisma.CustomerWhereInput = {}) {
  const customers = await prisma.customer.findMany({
    where,
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: {
      sales: { select: { saleDate: true, quantityKg: true, totalAmount: true, payments: { select: { amount: true } } } },
    },
  });
  return customers.map((c) => {
    let total = 0;
    let paid = 0;
    let kg = 0;
    let last: Date | null = null;
    for (const s of c.sales) {
      const b = saleBalance(s);
      total += b.total;
      paid += b.paid;
      kg += s.quantityKg;
      if (!last || s.saleDate > last) last = s.saleDate;
    }
    const { sales, ...rest } = c;
    return {
      ...rest,
      purchases: sales.length,
      kg: round(kg),
      total: round(total),
      paid: round(paid),
      balance: round(Math.max(0, total - paid)),
      lastPurchase: last,
    };
  });
}

/** Money still to be collected from all customers. */
export async function getTotalOutstanding() {
  const sales = await prisma.sale.findMany({ select: { totalAmount: true, payments: { select: { amount: true } } } });
  return round(sales.reduce((s, sale) => s + saleBalance(sale).balance, 0));
}

/** Money received from customers between two dates. */
export async function getPaymentsReceived(from: Date, to: Date) {
  const agg = await prisma.payment.aggregate({ where: { date: { gte: from, lte: to } }, _sum: { amount: true } });
  return round(toNumber(agg._sum.amount));
}

/** Kilograms of a recorded harvest that are not sold yet. */
export async function harvestAvailableKg(harvestId: string, exceptSaleId?: string) {
  const harvest = await prisma.harvest.findUnique({
    where: { id: harvestId },
    select: { actualQuantityKg: true, sales: { where: exceptSaleId ? { id: { not: exceptSaleId } } : undefined, select: { quantityKg: true } } },
  });
  if (!harvest || harvest.actualQuantityKg == null) return 0;
  return Math.max(0, Math.round((harvest.actualQuantityKg - harvest.sales.reduce((s, x) => s + x.quantityKg, 0)) * 1000) / 1000);
}

/**
 * Records a payment from a customer against their unpaid sales, oldest first.
 * Returns the amount that could not be used (more than they owe), or 0.
 */
export async function allocateCustomerPayment(input: {
  customerId: string;
  amount: number;
  date: Date;
  method: PaymentMethod;
  note?: string;
}) {
  const sales = await prisma.sale.findMany({
    where: { customerId: input.customerId },
    orderBy: [{ saleDate: "asc" }, { createdAt: "asc" }],
    select: { id: true, totalAmount: true, payments: { select: { amount: true } } },
  });
  let left = round(input.amount);
  const payments: Prisma.PaymentCreateManyInput[] = [];
  for (const sale of sales) {
    if (left <= 0) break;
    const { balance } = saleBalance(sale);
    if (balance <= 0) continue;
    const part = round(Math.min(balance, left));
    payments.push({ saleId: sale.id, amount: part, date: input.date, method: input.method, note: input.note });
    left = round(left - part);
  }
  if (left > 0) return left; // owes less than this - nothing saved
  const created = await prisma.payment.createManyAndReturn({ data: payments, include: { sale: { select: { customerName: true } } } });
  for (const { sale, ...p } of created) {
    await audit({
      action: "CREATE",
      entity: "payment",
      entityId: p.id,
      label: `${sale.customerName ?? ""} · LKR ${toNumber(p.amount).toFixed(2)} · ${dayLabel(p.date)}`,
      after: p,
    });
  }
  return 0;
}

/** The two in-house buyers come first in pick lists. */
export async function getCustomerOptions() {
  const rows = await prisma.customer.findMany({
    where: { active: true },
    orderBy: [{ type: "desc" }, { name: "asc" }],
    select: { id: true, name: true, type: true, phone: true },
  });
  const order = { VILLA: 0, TEA_FACTORY: 1, EXTERNAL: 2 } as const;
  return rows.sort((a, b) => order[a.type] - order[b.type] || a.name.localeCompare(b.name));
}
