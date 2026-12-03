import { endOfMonth, startOfDay, startOfYear, subYears } from "date-fns";
import { prisma } from "@/lib/prisma";
import { cropLabel } from "@/lib/crops";
import { parseDateRange, type DateRange } from "@/lib/date-range";
import type { CustomerType, ExpenseCategory } from "@prisma/client";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { getCropProfitability, getFinancialSummary, getPeriodSeries } from "@/lib/finance";
import { getQuantity, getTiming, isCompleted } from "@/lib/harvest";
import { getStockStatus } from "@/lib/stock";
import { toNumber } from "@/lib/utils";
import { cropName } from "@/lib/vegetables";
import type { Locale } from "@/i18n/config";
import { dictionaries } from "@/i18n/dictionaries";
import { REPORT_LABELS_SI } from "@/i18n/messages/reports";
import { formatLkr, type Report, type ReportColumn, type ReportRow } from "@/lib/report-format";
import { matchPreset } from "@/lib/report-periods";
import { getBatchSummaries, type BatchCropRow } from "@/lib/batches";
import { getPaymentsReceived, getTotalOutstanding, saleBalance } from "@/lib/customers";

/** Sidebar module each report belongs to (used to group reports and to show them on each page). */
export const REPORT_MODULES = [
  "Batches",
  "Crops",
  "Harvests",
  "Fertilizers",
  "Inventory",
  "Sales",
  "Expenses",
  "Finance",
] as const;
export type ReportModule = (typeof REPORT_MODULES)[number];

type ReportConfig = {
  label: string;
  module: ReportModule;
  /** Defaults to today when no date range is given. */
  daily: boolean;
  usesCrop: boolean;
  /** Can be limited to one batch (all crop reports, plus the batch report). */
  usesBatch?: boolean;
  /** Current-state report: the date range is not used. */
  snapshot?: boolean;
  /** Can be limited to one customer and a customer type. */
  usesCustomer?: boolean;
};

export const REPORT_TYPES = {
  "batch-summary": {
    label: "Batch Summary Report",
    module: "Batches",
    daily: false,
    usesCrop: false,
    usesBatch: true,
    snapshot: true,
  },
  crops: { label: "Crop Register Report", module: "Crops", daily: false, usesCrop: true },
  cultivation: { label: "Cultivation Report", module: "Crops", daily: true, usesCrop: true },
  "crop-performance": { label: "Crop Performance Report", module: "Crops", daily: false, usesCrop: true },
  harvest: { label: "Harvest Report", module: "Harvests", daily: true, usesCrop: true },
  "fertilizer-usage": { label: "Fertilizer Usage Report", module: "Fertilizers", daily: false, usesCrop: true },
  "fertilizer-stock": { label: "Fertilizer Stock & Purchases Report", module: "Fertilizers", daily: false, usesCrop: false },
  inventory: { label: "Inventory Report", module: "Inventory", daily: false, usesCrop: false, snapshot: true },
  "inventory-movements": { label: "Inventory Movements Report", module: "Inventory", daily: false, usesCrop: false },
  sales: { label: "Sales Report", module: "Sales", daily: true, usesCrop: true, usesCustomer: true },
  payments: { label: "Payments Received Report", module: "Sales", daily: true, usesCrop: false, usesCustomer: true },
  "customer-balances": {
    label: "Customer Balances Report",
    module: "Sales",
    daily: false,
    usesCrop: false,
    usesCustomer: true,
    snapshot: true,
  },
  expenses: { label: "Expense Report", module: "Expenses", daily: true, usesCrop: true },
  "monthly-financial": { label: "Monthly Financial Report", module: "Finance", daily: false, usesCrop: false },
  "annual-financial": { label: "Annual Financial Report", module: "Finance", daily: false, usesCrop: false },
  "profit-loss": { label: "Profit & Loss Report", module: "Finance", daily: false, usesCrop: false },
} satisfies Record<string, ReportConfig>;

export type ReportType = keyof typeof REPORT_TYPES;

export function reportConfig(type: ReportType): ReportConfig {
  return REPORT_TYPES[type];
}

export function reportsForModule(module: ReportModule): ReportType[] {
  return (Object.keys(REPORT_TYPES) as ReportType[]).filter((t) => REPORT_TYPES[t].module === module);
}

export type ReportParams = {
  type?: string;
  from?: string;
  to?: string;
  cropId?: string;
  batchId?: string;
  /** Sales reports: VILLA / TEA_FACTORY / EXTERNAL */
  customer?: string;
  /** Sales reports: one customer */
  customerId?: string;
  /** Expense report: expense category */
  category?: string;
};

const CUSTOMER_TYPES: CustomerType[] = ["VILLA", "TEA_FACTORY", "EXTERNAL"];

export function resolveReportParams(params: ReportParams) {
  const type: ReportType = params.type && params.type in REPORT_TYPES ? (params.type as ReportType) : "harvest";
  const cfg = reportConfig(type);

  let defaultFrom: Date | undefined;
  if (cfg.daily) defaultFrom = startOfDay(new Date());
  else if (type === "monthly-financial") defaultFrom = startOfYear(new Date());
  else if (type === "annual-financial") defaultFrom = startOfYear(subYears(new Date(), 4));

  const range = parseDateRange(params, defaultFrom);
  const cropId = cfg.usesCrop && params.cropId ? params.cropId : undefined;
  const batchId = (cfg.usesCrop || cfg.usesBatch) && params.batchId ? params.batchId : undefined;
  const customer =
    cfg.usesCustomer && CUSTOMER_TYPES.includes(params.customer as CustomerType)
      ? (params.customer as CustomerType)
      : undefined;
  const customerId = cfg.usesCustomer && params.customerId ? params.customerId : undefined;
  const category =
    type === "expenses" && EXPENSE_CATEGORIES.some((c) => c.value === params.category)
      ? (params.category as ExpenseCategory)
      : undefined;
  return { type, range, cropId, batchId, customer, customerId, category };
}

/**
 * The chosen calendar day ("2026-12-31") as a date at noon Sri Lanka time, so
 * it shows as that same day whatever the server's time zone is.
 */
const day = (input: string) => new Date(`${input}T12:00:00+05:30`);

function subtitle(range: DateRange, locale: Locale, filters: string[] = []) {
  const t = dictionaries[locale];
  const sameDay = range.fromInput === range.toInput;
  const from = t.fmt.date(day(range.fromInput));
  const dates = sameDay ? from : `${from} - ${t.fmt.date(day(range.toInput))}`;
  const preset = matchPreset(range.fromInput, range.toInput);
  const period = preset ? `${t.reports.presets[preset.key as keyof typeof t.reports.presets]} (${dates})` : dates;
  return [period, ...filters].join(" | ");
}

/** Letterhead period: "November 2026", "2026", "23 November 2026" or a date range. */
function periodLabel(range: DateRange, locale: Locale): string {
  const fmt = dictionaries[locale].fmt;
  const from = day(range.fromInput);
  const to = day(range.toInput);
  const sameDay = range.fromInput === range.toInput;
  if (sameDay) return fmt.date(from);
  const fullMonth =
    from.getDate() === 1 &&
    from.getMonth() === to.getMonth() &&
    from.getFullYear() === to.getFullYear() &&
    to.getDate() === endOfMonth(from).getDate();
  if (fullMonth) return fmt.monthYear(from);
  const fullYear =
    range.fromInput === `${from.getFullYear()}-01-01` && range.toInput === `${from.getFullYear()}-12-31`;
  if (fullYear) return String(from.getFullYear());
  return `${fmt.date(from)} - ${fmt.date(to)}`;
}

const sum = (rows: ReportRow[], key: string) => rows.reduce((s, r) => s + toNumber(r[key]), 0);

export async function buildReport(params: ReportParams, printedBy?: string, locale: Locale = "en"): Promise<Report> {
  const t = dictionaries[locale];
  /** Fixed labels in the report's language. */
  const L = (text: string) => (locale === "si" ? (REPORT_LABELS_SI[text] ?? text) : text);
  const label = (crop: { name: string; variety?: string | null; bedLocation?: string | null }) => cropLabel(crop, locale);
  const { type, range, cropId, batchId, customer, customerId, category } = resolveReportParams(params);
  const [crop, batch, buyer] = await Promise.all([
    cropId ? prisma.crop.findUnique({ where: { id: cropId } }) : null,
    batchId ? prisma.batch.findUnique({ where: { id: batchId }, include: { crops: { select: { id: true } } } }) : null,
    customerId ? prisma.customer.findUnique({ where: { id: customerId }, select: { name: true } }) : null,
  ]);
  const saleWhere = { customerType: customer, customerId };
  // One crop, the crops of one batch, or no crop filter.
  const cropFilter = cropId ?? (batch ? { in: batch.crops.map((c) => c.id) } : undefined);
  const filters = [
    batch ? t.reports.filter.batch(batch.name) : null,
    crop ? t.reports.filter.crop(label(crop)) : null,
    customer ? t.reports.filter.soldTo(t.common.customerType[customer]) : null,
    buyer ? t.reports.filter.customer(buyer.name) : null,
    category ? t.reports.filter.category(t.common.expenseCategory[category].label) : null,
  ].filter((f): f is string => f !== null);
  const snapshot = reportConfig(type).snapshot;
  const base = {
    type,
    locale,
    title: t.reports.types[type],
    subtitle: snapshot ? [t.reports.asAt(t.fmt.date(new Date())), ...filters].join(" | ") : subtitle(range, locale, filters),
    period: snapshot ? t.reports.asAt(t.fmt.date(new Date())) : periodLabel(range, locale),
    filters,
    generatedAt: t.fmt.dateTime(new Date()),
    printedBy,
  };
  const dates = { gte: range.from, lte: range.to };

  switch (type) {
    case "cultivation": {
      const [crops, usages, harvests] = await Promise.all([
        prisma.crop.findMany({
          where: {
            id: cropFilter,
            // A chosen batch shows all of its crops.
            ...(batch ? {} : { OR: [{ status: { in: ["GROWING", "HARVESTING"] } }, { plantedDate: dates }] }),
          },
          orderBy: { plantedDate: "asc" },
        }),
        prisma.fertilizerUsage.findMany({
          where: { date: dates, cropId: cropFilter },
          include: { crop: true, fertilizer: true },
          orderBy: { date: "asc" },
        }),
        prisma.harvest.count({ where: { actualDate: dates, cropId: cropFilter } }),
      ]);
      const cropRows: ReportRow[] = crops.map((c) => ({
        crop: label(c),
        status: t.common.cropStatus[c.status],
        planted: c.plantedDate.toISOString(),
        expectedHarvest: c.expectedHarvestDate.toISOString(),
        plants: c.plantedQuantity,
        expectedYield: c.expectedYieldKg,
      }));
      const usageRows: ReportRow[] = usages.map((u) => ({
        date: u.date.toISOString(),
        crop: label(u.crop),
        fertilizer: u.fertilizer.name,
        quantity: `${u.quantity} ${u.fertilizer.unit}`,
        notes: u.notes,
      }));
      return {
        ...base,
        summary: [
          { label: L("Active crops"), value: String(crops.filter((c) => c.status === "GROWING" || c.status === "HARVESTING").length) },
          { label: L("Fertilizer applications"), value: String(usages.length) },
          { label: L("Harvests recorded"), value: String(harvests) },
        ],
        sections: [
          {
            title: L("Crops in the polytunnel"),
            columns: [
              { key: "crop", header: L("Crop") },
              { key: "status", header: L("Status") },
              { key: "planted", header: L("Planted"), format: "date" },
              { key: "expectedHarvest", header: L("Expected harvest"), format: "date" },
              { key: "plants", header: L("Plants"), format: "number" },
              { key: "expectedYield", header: L("Expected yield"), format: "kg" },
            ],
            rows: cropRows,
          },
          {
            title: L("Fertilizer applied"),
            columns: [
              { key: "date", header: L("Date"), format: "date" },
              { key: "crop", header: L("Crop") },
              { key: "fertilizer", header: L("Fertilizer") },
              { key: "quantity", header: L("Quantity") },
              { key: "notes", header: L("Notes") },
            ],
            rows: usageRows,
          },
        ],
      };
    }

    case "harvest": {
      const harvests = await prisma.harvest.findMany({
        where: { cropId: cropFilter, OR: [{ scheduledDate: dates }, { actualDate: dates }] },
        include: { crop: true },
        orderBy: { scheduledDate: "asc" },
      });
      const rows: ReportRow[] = harvests.map((h) => {
        const timing = getTiming(h);
        const qty = getQuantity(h);
        return {
          crop: label(h.crop),
          scheduled: h.scheduledDate.toISOString(),
          expected: h.expectedQuantityKg,
          harvested: h.actualDate?.toISOString() ?? null,
          actual: h.actualQuantityKg,
          variance: qty ? qty.variancePct : null,
          timing: t.common.harvestTiming[timing.status](timing.days),
          quantity: qty ? t.common.harvestQuantity[qty.status] : null,
          _highlight:
            timing.status === "OVERDUE" || timing.status === "LATE" || qty?.status === "BELOW"
              ? "danger"
              : timing.status === "DUE_SOON"
                ? "warning"
                : null,
        };
      });
      const completed = harvests.filter(isCompleted);
      return {
        ...base,
        summary: [
          { label: L("Harvests"), value: String(harvests.length) },
          { label: L("Completed"), value: String(completed.length) },
          { label: L("Total harvested"), value: `${sum(rows, "actual").toFixed(2)} kg` },
          { label: L("Late / overdue"), value: String(harvests.filter((h) => ["LATE", "OVERDUE"].includes(getTiming(h).status)).length) },
          { label: L("Below target"), value: String(harvests.filter((h) => getQuantity(h)?.status === "BELOW").length) },
        ],
        sections: [
          {
            columns: [
              { key: "crop", header: L("Crop") },
              { key: "scheduled", header: L("Scheduled"), format: "date" },
              { key: "expected", header: L("Expected"), format: "kg" },
              { key: "harvested", header: L("Harvested on"), format: "date" },
              { key: "actual", header: L("Actual"), format: "kg" },
              { key: "variance", header: L("Variance"), format: "percent" },
              { key: "timing", header: L("Timing") },
              { key: "quantity", header: L("Quantity status") },
            ],
            rows,
            totals: { crop: L("Total"), expected: sum(rows, "expected"), actual: sum(rows, "actual") },
          },
        ],
        notes: [L("Highlighted rows: overdue, late or below the expected quantity.")],
      };
    }

    case "sales": {
      const sales = await prisma.sale.findMany({
        where: { saleDate: dates, cropId: cropFilter, ...saleWhere },
        include: { crop: true, customer: { select: { name: true } }, payments: { select: { amount: true } } },
        orderBy: { saleDate: "asc" },
      });
      const rows: ReportRow[] = sales.map((s) => {
        const b = saleBalance(s);
        return {
          date: s.saleDate.toISOString(),
          crop: label(s.crop),
          customer: `${s.customer.name} (${t.common.customerTypeShort[s.customerType]})`,
          quantity: s.quantityKg,
          unitPrice: toNumber(s.unitPrice),
          total: b.total,
          paid: b.paid,
          balance: b.balance,
          status: t.customers.status[b.status],
          _highlight: b.status === "UNPAID" ? "danger" : b.status === "PARTLY_PAID" ? "warning" : null,
        };
      });
      const byType = (t: string) =>
        sales.filter((s) => s.customerType === t).reduce((a, s) => a + toNumber(s.totalAmount), 0);
      return {
        ...base,
        summary: [
          { label: L("Total revenue"), value: formatLkr(sum(rows, "total")) },
          { label: L("Received"), value: formatLkr(sum(rows, "paid")) },
          { label: L("To collect"), value: formatLkr(sum(rows, "balance")) },
          { label: L("Quantity sold"), value: `${sum(rows, "quantity").toFixed(2)} kg` },
          { label: L("Villa"), value: formatLkr(byType("VILLA")) },
          { label: L("Tea Factory"), value: formatLkr(byType("TEA_FACTORY")) },
          { label: L("External"), value: formatLkr(byType("EXTERNAL")) },
        ],
        sections: [
          {
            columns: [
              { key: "date", header: L("Date"), format: "date" },
              { key: "crop", header: L("Vegetable") },
              { key: "customer", header: L("Customer") },
              { key: "quantity", header: L("Quantity"), format: "kg" },
              { key: "unitPrice", header: L("Unit price"), format: "currency" },
              { key: "total", header: L("Total"), format: "currency" },
              { key: "paid", header: L("Paid"), format: "currency" },
              { key: "balance", header: L("Balance"), format: "currency" },
              { key: "status", header: L("Status") },
            ],
            rows,
            totals: {
              date: L("Total"),
              quantity: sum(rows, "quantity"),
              total: sum(rows, "total"),
              paid: sum(rows, "paid"),
              balance: sum(rows, "balance"),
            },
          },
        ],
        notes: [L("Highlighted sales are unpaid (red) or partly paid (yellow).")],
      };
    }

    case "payments": {
      const payments = await prisma.payment.findMany({
        where: { date: dates, sale: saleWhere },
        include: { sale: { include: { crop: true, customer: { select: { name: true } } } } },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      });
      const rows: ReportRow[] = payments.map((p) => ({
        date: p.date.toISOString(),
        customer: p.sale.customer.name,
        crop: label(p.sale.crop),
        saleDate: p.sale.saleDate.toISOString(),
        method: t.customers.methods[p.method],
        note: p.note,
        amount: toNumber(p.amount),
      }));
      const byMethod = (["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"] as const)
        .map((m) => ({ m, total: payments.filter((p) => p.method === m).reduce((s, p) => s + toNumber(p.amount), 0) }))
        .filter((x) => x.total > 0);
      return {
        ...base,
        summary: [
          { label: L("Received"), value: formatLkr(sum(rows, "amount")) },
          { label: L("Payments"), value: String(rows.length) },
          ...byMethod.map((x) => ({ label: t.customers.methods[x.m], value: formatLkr(x.total) })),
        ],
        sections: [
          {
            columns: [
              { key: "date", header: L("Date"), format: "date" },
              { key: "customer", header: L("Customer") },
              { key: "crop", header: L("Vegetable") },
              { key: "saleDate", header: L("Sale date"), format: "date" },
              { key: "method", header: L("Method") },
              { key: "note", header: L("Note") },
              { key: "amount", header: L("Amount"), format: "currency" },
            ],
            rows,
            totals: { date: L("Total"), amount: sum(rows, "amount") },
          },
        ],
      };
    }

    case "customer-balances": {
      const customers = await prisma.customer.findMany({
        where: { id: customerId, type: customer },
        orderBy: { name: "asc" },
        include: {
          sales: {
            orderBy: { saleDate: "asc" },
            include: { crop: true, payments: { orderBy: { date: "asc" } } },
          },
        },
      });
      // One customer: a statement of each purchase and payment.
      if (customerId) {
        const c = customers[0];
        const sales = (c?.sales ?? []).map((s) => ({ ...s, ...saleBalance(s) }));
        const saleRows: ReportRow[] = sales.map((s) => ({
          date: s.saleDate.toISOString(),
          crop: label(s.crop),
          quantity: s.quantityKg,
          total: s.total,
          paid: s.paid,
          balance: s.balance,
          status: t.customers.status[s.status],
          _highlight: s.status === "UNPAID" ? "danger" : s.status === "PARTLY_PAID" ? "warning" : null,
        }));
        const paymentRows: ReportRow[] = sales.flatMap((s) =>
          s.payments.map((p) => ({
            date: p.date.toISOString(),
            crop: label(s.crop),
            saleDate: s.saleDate.toISOString(),
            method: t.customers.methods[p.method],
            note: p.note,
            amount: toNumber(p.amount),
          })),
        );
        return {
          ...base,
          summary: [
            { label: L("Purchases"), value: String(saleRows.length) },
            { label: L("Total"), value: formatLkr(sum(saleRows, "total")) },
            { label: L("Paid"), value: formatLkr(sum(saleRows, "paid")) },
            { label: L("Balance"), value: formatLkr(sum(saleRows, "balance")) },
          ],
          sections: [
            {
              title: L("Purchases"),
              columns: [
                { key: "date", header: L("Date"), format: "date" },
                { key: "crop", header: L("Vegetable") },
                { key: "quantity", header: L("Quantity"), format: "kg" },
                { key: "total", header: L("Total"), format: "currency" },
                { key: "paid", header: L("Paid"), format: "currency" },
                { key: "balance", header: L("Balance"), format: "currency" },
                { key: "status", header: L("Status") },
              ],
              rows: saleRows,
              totals: {
                date: L("Total"),
                quantity: sum(saleRows, "quantity"),
                total: sum(saleRows, "total"),
                paid: sum(saleRows, "paid"),
                balance: sum(saleRows, "balance"),
              },
            },
            {
              title: L("Payments"),
              columns: [
                { key: "date", header: L("Date"), format: "date" },
                { key: "crop", header: L("Vegetable") },
                { key: "saleDate", header: L("Sale date"), format: "date" },
                { key: "method", header: L("Method") },
                { key: "note", header: L("Note") },
                { key: "amount", header: L("Amount"), format: "currency" },
              ],
              rows: paymentRows,
              totals: { date: L("Total"), amount: sum(paymentRows, "amount") },
            },
          ],
        };
      }
      // All customers: what each one bought, paid and still owes.
      const rows: ReportRow[] = customers
        .filter((c) => c.sales.length > 0)
        .map((c) => {
          const b = c.sales.map(saleBalance);
          const total = b.reduce((s, x) => s + x.total, 0);
          const paid = b.reduce((s, x) => s + x.paid, 0);
          const balance = b.reduce((s, x) => s + x.balance, 0);
          return {
            customer: c.name,
            type: t.common.customerTypeShort[c.type],
            phone: c.phone,
            purchases: c.sales.length,
            last: c.sales[c.sales.length - 1].saleDate.toISOString(),
            total,
            paid,
            balance,
            _highlight: balance > 0 ? ("warning" as const) : null,
          };
        })
        .sort((a, b) => Number(b.balance) - Number(a.balance));
      return {
        ...base,
        summary: [
          { label: L("Customers"), value: String(rows.length) },
          { label: L("Total revenue"), value: formatLkr(sum(rows, "total")) },
          { label: L("Received"), value: formatLkr(sum(rows, "paid")) },
          { label: L("To collect"), value: formatLkr(sum(rows, "balance")) },
        ],
        sections: [
          {
            columns: [
              { key: "customer", header: L("Customer") },
              { key: "type", header: L("Type") },
              { key: "phone", header: L("Phone") },
              { key: "purchases", header: L("Purchases"), format: "number" },
              { key: "last", header: L("Last purchase"), format: "date" },
              { key: "total", header: L("Total"), format: "currency" },
              { key: "paid", header: L("Paid"), format: "currency" },
              { key: "balance", header: L("Balance"), format: "currency" },
            ],
            rows,
            totals: {
              customer: L("Total"),
              purchases: sum(rows, "purchases"),
              total: sum(rows, "total"),
              paid: sum(rows, "paid"),
              balance: sum(rows, "balance"),
            },
          },
        ],
        notes: [L("Highlighted customers still owe money. Choose a customer to see each purchase and payment.")],
      };
    }

    case "expenses": {
      const expenses = await prisma.expense.findMany({
        where: { date: dates, cropId: cropFilter, category },
        include: { crop: true },
        orderBy: { date: "asc" },
      });
      const rows: ReportRow[] = expenses.map((e) => ({
        date: e.date.toISOString(),
        category: t.common.expenseCategory[e.category].label,
        description: e.description,
        crop: e.crop ? label(e.crop) : L("General"),
        amount: toNumber(e.amount),
      }));
      const categories = [...new Set(rows.map((r) => String(r.category)))];
      return {
        ...base,
        summary: [
          { label: L("Total expenses"), value: formatLkr(sum(rows, "amount")) },
          ...categories.map((c) => ({
            label: c,
            value: formatLkr(sum(rows.filter((r) => r.category === c), "amount")),
          })),
        ],
        sections: [
          {
            columns: [
              { key: "date", header: L("Date"), format: "date" },
              { key: "category", header: L("Category") },
              { key: "description", header: L("Description") },
              { key: "crop", header: L("Crop") },
              { key: "amount", header: L("Amount"), format: "currency" },
            ],
            rows,
            totals: { date: L("Total"), amount: sum(rows, "amount") },
          },
        ],
      };
    }

    case "monthly-financial":
    case "annual-financial": {
      const g = type === "monthly-financial" ? "month" : "year";
      const [series, summary] = await Promise.all([
        getPeriodSeries(range.from, range.to, g, locale),
        getFinancialSummary(range.from, range.to, locale),
      ]);
      const rows: ReportRow[] = series.map((r) => ({
        period: r.label,
        revenue: r.revenue,
        expenses: r.expenses,
        profit: r.profit,
        _highlight: r.profit < 0 ? "danger" : null,
      }));
      return {
        ...base,
        summary: [
          { label: L("Total revenue"), value: formatLkr(summary.totalRevenue) },
          { label: L("Total expenses"), value: formatLkr(summary.totalExpenses) },
          { label: summary.netProfit >= 0 ? L("Net profit") : L("Net loss"), value: formatLkr(summary.netProfit) },
        ],
        sections: [
          {
            title: g === "month" ? L("Monthly summary") : L("Annual summary"),
            columns: [
              { key: "period", header: g === "month" ? L("Month") : L("Year") },
              { key: "revenue", header: L("Income"), format: "currency" },
              { key: "expenses", header: L("Expenses"), format: "currency" },
              { key: "profit", header: L("Net profit / loss"), format: "currency" },
            ],
            rows,
            totals: {
              period: L("Total"),
              revenue: summary.totalRevenue,
              expenses: summary.totalExpenses,
              profit: summary.netProfit,
            },
          },
          {
            title: L("Income by customer"),
            columns: [
              { key: "label", header: L("Customer") },
              { key: "quantityKg", header: L("Quantity"), format: "kg" },
              { key: "revenue", header: L("Income"), format: "currency" },
            ],
            rows: summary.revenueByCustomer.map((r) => ({ label: r.label, quantityKg: r.quantityKg, revenue: r.revenue })),
          },
          {
            title: L("Expenses by category"),
            columns: [
              { key: "label", header: L("Category") },
              { key: "amount", header: L("Amount"), format: "currency" },
            ],
            rows: summary.expenseByCategory.map((e) => ({ label: e.label, amount: e.amount })),
          },
        ],
        notes: [L("Highlighted periods made a loss.")],
      };
    }

    case "crop-performance": {
      const [crops, profits] = await Promise.all([
        prisma.crop.findMany({
          where: { id: cropFilter, plantedDate: { lte: range.to } },
          include: { harvests: true },
          orderBy: { plantedDate: "asc" },
        }),
        getCropProfitability(undefined, cropId, batchId),
      ]);
      const profitMap = new Map(profits.map((p) => [p.cropId, p]));
      const rows: ReportRow[] = crops.map((c) => {
        const done = c.harvests.filter(isCompleted);
        const harvested = done.reduce((s, h) => s + (h.actualQuantityKg ?? 0), 0);
        const onTime = done.filter((h) => getTiming(h).status !== "LATE").length;
        const below = done.filter((h) => getQuantity(h)?.status === "BELOW").length;
        const achievement = c.expectedYieldKg > 0 ? (harvested / c.expectedYieldKg) * 100 : null;
        const p = profitMap.get(c.id);
        return {
          crop: label(c),
          status: t.common.cropStatus[c.status],
          expectedYield: c.expectedYieldKg,
          harvested,
          achievement,
          onTime: done.length ? (onTime / done.length) * 100 : null,
          below,
          revenue: p?.revenue ?? 0,
          profit: p?.profit ?? 0,
          _highlight: below > 0 || (p?.profit ?? 0) < 0 ? "danger" : null,
        };
      });
      return {
        ...base,
        summary: [
          { label: L("Crops"), value: String(rows.length) },
          { label: L("Total harvested"), value: `${sum(rows, "harvested").toFixed(2)} kg` },
          { label: L("Total revenue"), value: formatLkr(sum(rows, "revenue")) },
          { label: L("Total crop profit"), value: formatLkr(sum(rows, "profit")) },
        ],
        sections: [
          {
            columns: [
              { key: "crop", header: L("Crop") },
              { key: "status", header: L("Status") },
              { key: "expectedYield", header: L("Expected yield"), format: "kg" },
              { key: "harvested", header: L("Harvested"), format: "kg" },
              { key: "achievement", header: L("Yield achieved"), format: "percent" },
              { key: "onTime", header: L("On-time harvests"), format: "percent" },
              { key: "below", header: L("Below target"), format: "number" },
              { key: "revenue", header: L("Revenue"), format: "currency" },
              { key: "profit", header: L("Profit / loss"), format: "currency" },
            ],
            rows,
          },
        ],
        notes: [L("Highlighted crops had below-target harvests or made a loss.")],
      };
    }

    case "fertilizer-usage": {
      const usages = await prisma.fertilizerUsage.findMany({
        where: { date: dates, cropId: cropFilter },
        include: { crop: true, fertilizer: true },
        orderBy: { date: "asc" },
      });
      const rows: ReportRow[] = usages.map((u) => ({
        date: u.date.toISOString(),
        fertilizer: u.fertilizer.name,
        type: t.common.fertilizerType[u.fertilizer.type],
        crop: label(u.crop),
        quantity: u.quantity,
        unit: u.fertilizer.unit,
      }));
      const totals = new Map<string, { name: string; unit: string; quantity: number; uses: number }>();
      for (const u of usages) {
        const t = totals.get(u.fertilizerId) ?? { name: u.fertilizer.name, unit: u.fertilizer.unit, quantity: 0, uses: 0 };
        t.quantity += u.quantity;
        t.uses += 1;
        totals.set(u.fertilizerId, t);
      }
      return {
        ...base,
        summary: [
          { label: L("Applications"), value: String(usages.length) },
          { label: L("Fertilizer types used"), value: String(totals.size) },
        ],
        sections: [
          {
            title: L("Usage by fertilizer"),
            columns: [
              { key: "name", header: L("Fertilizer") },
              { key: "uses", header: L("Applications"), format: "number" },
              { key: "quantity", header: L("Total used"), format: "number" },
              { key: "unit", header: L("Unit") },
            ],
            rows: [...totals.values()].map((t) => ({ ...t })),
          },
          {
            title: L("Usage log"),
            columns: [
              { key: "date", header: L("Date"), format: "date" },
              { key: "fertilizer", header: L("Fertilizer") },
              { key: "type", header: L("Type") },
              { key: "crop", header: L("Crop") },
              { key: "quantity", header: L("Quantity"), format: "number" },
              { key: "unit", header: L("Unit") },
            ],
            rows,
          },
        ],
      };
    }

    case "profit-loss": {
      const [summary, received, outstanding] = await Promise.all([
        getFinancialSummary(range.from, range.to, locale),
        getPaymentsReceived(range.from, range.to),
        getTotalOutstanding(),
      ]);
      const rows: ReportRow[] = [
        ...summary.revenueByCustomer.map((r) => ({ section: L("Income"), item: t.reports.salesItem(r.label), amount: r.revenue })),
        { section: L("Income"), item: L("Total income"), amount: summary.totalRevenue, _highlight: null },
        ...summary.expenseByCategory.map((e) => ({ section: L("Expenses"), item: e.label, amount: e.amount })),
        { section: L("Expenses"), item: L("Total expenses"), amount: summary.totalExpenses },
        {
          section: L("Result"),
          item: summary.netProfit >= 0 ? L("Net profit") : L("Net loss"),
          amount: summary.netProfit,
          _highlight: summary.netProfit < 0 ? "danger" : null,
        },
      ];
      return {
        ...base,
        summary: [
          { label: L("Total income"), value: formatLkr(summary.totalRevenue) },
          { label: L("Total expenses"), value: formatLkr(summary.totalExpenses) },
          { label: summary.netProfit >= 0 ? L("Net profit") : L("Net loss"), value: formatLkr(summary.netProfit) },
          { label: L("Profit margin"), value: summary.margin == null ? "-" : `${summary.margin}%` },
          { label: L("Received"), value: formatLkr(received) },
          { label: L("To collect"), value: formatLkr(outstanding) },
        ],
        sections: [
          {
            columns: [
              { key: "section", header: L("Section") },
              { key: "item", header: L("Item") },
              { key: "amount", header: L("Amount"), format: "currency" },
            ],
            rows,
          },
        ],
        notes: [L("Net Profit = Total Revenue - Total Expenses")],
      };
    }

    case "batch-summary": {
      const batches = await getBatchSummaries(batchId);
      if (!batchId) {
        // All batches side by side.
        const rows: ReportRow[] = batches.map((b) => ({
          batch: b.name,
          started: b.startDate.toISOString(),
          ends: b.endDate?.toISOString() ?? null,
          status: b.active ? L("Active") : L("Finished"),
          crops: b.totals.crops,
          plants: b.totals.plants,
          harvested: b.totals.harvestedKg,
          expected: b.totals.expectedKg,
          revenue: b.totals.revenue,
          costs: b.totals.totalCost,
          profit: b.totals.profit,
          _highlight: b.totals.profit < 0 ? "danger" : null,
        }));
        return {
          ...base,
          summary: [
            { label: L("Batches"), value: String(rows.length) },
            { label: L("Total harvested"), value: `${sum(rows, "harvested").toFixed(2)} kg` },
            { label: L("Total revenue"), value: formatLkr(sum(rows, "revenue")) },
            { label: L("Total profit"), value: formatLkr(sum(rows, "profit")) },
          ],
          sections: [
            {
              columns: [
                { key: "batch", header: L("Batch") },
                { key: "started", header: L("Started"), format: "date" },
                { key: "ends", header: L("Ends"), format: "date" },
                { key: "status", header: L("Status") },
                { key: "crops", header: L("Crops"), format: "number" },
                { key: "plants", header: L("Plants"), format: "number" },
                { key: "harvested", header: L("Harvested"), format: "kg" },
                { key: "expected", header: L("Expected"), format: "kg" },
                { key: "revenue", header: L("Revenue"), format: "currency" },
                { key: "costs", header: L("Costs"), format: "currency" },
                { key: "profit", header: L("Profit / loss"), format: "currency" },
              ],
              rows,
              totals: {
                batch: L("Total"),
                crops: sum(rows, "crops"),
                plants: sum(rows, "plants"),
                harvested: sum(rows, "harvested"),
                expected: sum(rows, "expected"),
                revenue: sum(rows, "revenue"),
                costs: sum(rows, "costs"),
                profit: sum(rows, "profit"),
              },
            },
          ],
          notes: [L("Choose a batch to see each of its crops. Highlighted batches made a loss.")],
        };
      }

      const b = batches[0];
      const toRow = (c: BatchCropRow): ReportRow => ({
        crop: label(c),
        planted: c.plantedDate.toISOString(),
        every: c.harvestIntervalDays,
        harvests: c.harvestIntervalDays ? t.reports.doneOf(c.harvestsDone, c.harvestsPlanned) : String(c.harvestsDone),
        seasonEnd: c.seasonEndDate?.toISOString() ?? null,
        expected: c.expectedYieldKg,
        harvested: c.harvestedKg,
        achievement: c.expectedYieldKg > 0 ? (c.harvestedKg / c.expectedYieldKg) * 100 : null,
        revenue: c.revenue,
        costs: c.totalCost,
        profit: c.profit,
        status: t.common.cropStatus[c.status],
        _highlight: c.profit < 0 ? "danger" : null,
      });
      const moneyColumns: ReportColumn[] = [
        { key: "revenue", header: L("Revenue"), format: "currency" },
        { key: "costs", header: L("Costs"), format: "currency" },
        { key: "profit", header: L("Profit / loss"), format: "currency" },
        { key: "status", header: L("Status") },
      ];
      const totalsOf = (rows: ReportRow[]) => ({
        crop: L("Total"),
        expected: sum(rows, "expected"),
        harvested: sum(rows, "harvested"),
        revenue: sum(rows, "revenue"),
        costs: sum(rows, "costs"),
        profit: sum(rows, "profit"),
      });
      const repeated = b?.repeated.map(toRow) ?? [];
      const single = b?.single.map(toRow) ?? [];
      const ends = b?.endDate ? t.fmt.date(b.endDate) : t.reports.ongoing;
      return {
        ...base,
        summary: b
          ? [
              { label: L("Period"), value: `${t.fmt.date(b.startDate)} - ${ends}` },
              { label: L("Crops"), value: t.reports.batchCrops(b.totals.crops, b.repeated.length, b.single.length) },
              { label: L("Plants"), value: String(b.totals.plants) },
              { label: L("Harvested"), value: t.reports.ofKg(b.totals.harvestedKg.toFixed(2), b.totals.expectedKg.toFixed(2)) },
              { label: L("Revenue"), value: formatLkr(b.totals.revenue) },
              { label: b.totals.profit >= 0 ? L("Profit") : L("Loss"), value: formatLkr(b.totals.profit) },
            ]
          : [],
        sections: [
          {
            title: L("Repeated harvest crops"),
            columns: [
              { key: "crop", header: L("Crop") },
              { key: "every", header: L("Every (days)"), format: "number" },
              { key: "harvests", header: L("Harvests") },
              { key: "seasonEnd", header: L("Season ends"), format: "date" },
              { key: "expected", header: L("Expected"), format: "kg" },
              { key: "harvested", header: L("Harvested"), format: "kg" },
              { key: "achievement", header: L("Achieved"), format: "percent" },
              ...moneyColumns,
            ],
            rows: repeated,
            totals: totalsOf(repeated),
          },
          {
            title: L("Single harvest crops"),
            columns: [
              { key: "crop", header: L("Crop") },
              { key: "planted", header: L("Planted"), format: "date" },
              { key: "harvests", header: L("Harvests") },
              { key: "expected", header: L("Expected"), format: "kg" },
              { key: "harvested", header: L("Harvested"), format: "kg" },
              { key: "achievement", header: L("Achieved"), format: "percent" },
              ...moneyColumns,
            ],
            rows: single,
            totals: totalsOf(single),
          },
        ],
        notes: [L("Costs are direct expenses plus the estimated fertilizer cost. Highlighted crops made a loss.")],
      };
    }

    case "crops": {
      // Crops planted in the period plus every crop still growing / harvesting.
      const crops = await prisma.crop.findMany({
        where: {
          id: cropFilter,
          ...(batch ? {} : { OR: [{ plantedDate: dates }, { status: { in: ["GROWING", "HARVESTING"] } }] }),
        },
        include: { harvests: { select: { actualQuantityKg: true, actualDate: true } } },
        orderBy: { plantedDate: "asc" },
      });
      const rows: ReportRow[] = crops.map((c) => {
        const harvested = c.harvests.reduce((s, h) => s + (h.actualQuantityKg ?? 0), 0);
        return {
          crop: cropName(c.name, locale),
          scientificName: c.scientificName,
          variety: c.variety,
          bed: c.bedLocation,
          planted: c.plantedDate.toISOString(),
          expectedHarvest: c.expectedHarvestDate.toISOString(),
          plants: c.plantedQuantity,
          expectedYield: c.expectedYieldKg,
          harvested,
          progress: c.expectedYieldKg > 0 ? (harvested / c.expectedYieldKg) * 100 : null,
          status: t.common.cropStatus[c.status],
          _highlight: c.status === "FAILED" ? "danger" : null,
        };
      });
      const count = (s: string) => crops.filter((c) => c.status === s).length;
      return {
        ...base,
        summary: [
          { label: L("Crops"), value: String(crops.length) },
          { label: L("Growing"), value: String(count("GROWING")) },
          { label: L("Harvesting"), value: String(count("HARVESTING")) },
          { label: L("Completed"), value: String(count("COMPLETED")) },
          { label: L("Total plants"), value: String(crops.reduce((s, c) => s + c.plantedQuantity, 0)) },
          { label: L("Total harvested"), value: `${sum(rows, "harvested").toFixed(2)} kg` },
        ],
        sections: [
          {
            columns: [
              { key: "crop", header: L("Vegetable") },
              { key: "scientificName", header: L("Scientific name") },
              { key: "variety", header: L("Variety") },
              { key: "bed", header: L("Bed") },
              { key: "planted", header: L("Planted"), format: "date" },
              { key: "expectedHarvest", header: L("Expected harvest"), format: "date" },
              { key: "plants", header: L("Plants"), format: "number" },
              { key: "expectedYield", header: L("Expected yield"), format: "kg" },
              { key: "harvested", header: L("Harvested"), format: "kg" },
              { key: "progress", header: L("Progress"), format: "percent" },
              { key: "status", header: L("Status") },
            ],
            rows,
            totals: {
              crop: L("Total"),
              plants: sum(rows, "plants"),
              expectedYield: sum(rows, "expectedYield"),
              harvested: sum(rows, "harvested"),
            },
          },
        ],
        notes: [L("Includes crops planted in the period and all crops still growing or harvesting.")],
      };
    }

    case "fertilizer-stock": {
      const [fertilizers, purchases] = await Promise.all([
        prisma.fertilizer.findMany({
          orderBy: { name: "asc" },
          include: { usages: { where: { date: dates }, select: { quantity: true } } },
        }),
        prisma.fertilizerPurchase.findMany({
          where: { date: dates },
          include: { fertilizer: true },
          orderBy: { date: "asc" },
        }),
      ]);
      const stockRows: ReportRow[] = fertilizers.map((f) => {
        const status = getStockStatus(f.currentStock, f.reorderLevel);
        return {
          name: f.name,
          type: t.common.fertilizerType[f.type],
          purchased: purchases.filter((p) => p.fertilizerId === f.id).reduce((s, p) => s + p.quantity, 0),
          used: f.usages.reduce((s, u) => s + u.quantity, 0),
          stock: f.currentStock,
          reorder: f.reorderLevel,
          unit: f.unit,
          status: t.common.stockStatus[status],
          _highlight: status === "OUT" ? "danger" : status === "LOW" ? "warning" : null,
        };
      });
      const purchaseRows: ReportRow[] = purchases.map((p) => ({
        date: p.date.toISOString(),
        fertilizer: p.fertilizer.name,
        quantity: p.quantity,
        unit: p.fertilizer.unit,
        cost: toNumber(p.totalCost),
        unitCost: p.quantity > 0 ? toNumber(p.totalCost) / p.quantity : null,
      }));
      return {
        ...base,
        summary: [
          { label: L("Fertilizer types"), value: String(fertilizers.length) },
          { label: L("Purchases"), value: String(purchases.length) },
          { label: L("Purchase cost"), value: formatLkr(sum(purchaseRows, "cost")) },
          { label: L("To reorder"), value: String(stockRows.filter((r) => r._highlight).length) },
        ],
        sections: [
          {
            title: L("Stock position"),
            columns: [
              { key: "name", header: L("Fertilizer") },
              { key: "type", header: L("Type") },
              { key: "purchased", header: L("Purchased"), format: "number" },
              { key: "used", header: L("Used"), format: "number" },
              { key: "stock", header: L("In stock now"), format: "number" },
              { key: "reorder", header: L("Reorder level"), format: "number" },
              { key: "unit", header: L("Unit") },
              { key: "status", header: L("Status") },
            ],
            rows: stockRows,
          },
          {
            title: L("Purchases"),
            columns: [
              { key: "date", header: L("Date"), format: "date" },
              { key: "fertilizer", header: L("Fertilizer") },
              { key: "quantity", header: L("Quantity"), format: "number" },
              { key: "unit", header: L("Unit") },
              { key: "unitCost", header: L("Unit cost"), format: "currency" },
              { key: "cost", header: L("Total cost"), format: "currency" },
            ],
            rows: purchaseRows,
            totals: { date: L("Total"), cost: sum(purchaseRows, "cost") },
          },
        ],
        notes: [L("Purchased and used quantities are for the selected period. Highlighted fertilizers need reordering.")],
      };
    }

    case "inventory-movements": {
      const movements = await prisma.inventoryMovement.findMany({
        where: { date: dates },
        include: { item: true },
        orderBy: { date: "asc" },
      });
      const rows: ReportRow[] = movements.map((m) => ({
        date: m.date.toISOString(),
        item: m.item.name,
        category: t.common.inventoryCategory[m.item.category],
        movement: m.type === "IN" ? L("Stock in") : L("Stock out"),
        quantity: m.quantity,
        unit: m.item.unit,
        note: m.note,
      }));
      const totals = new Map<string, { item: string; unit: string; inQty: number; outQty: number; stock: number }>();
      for (const m of movements) {
        const t = totals.get(m.itemId) ?? { item: m.item.name, unit: m.item.unit, inQty: 0, outQty: 0, stock: m.item.quantity };
        if (m.type === "IN") t.inQty += m.quantity;
        else t.outQty += m.quantity;
        totals.set(m.itemId, t);
      }
      return {
        ...base,
        summary: [
          { label: L("Movements"), value: String(movements.length) },
          { label: L("Stock in"), value: String(movements.filter((m) => m.type === "IN").length) },
          { label: L("Stock out"), value: String(movements.filter((m) => m.type === "OUT").length) },
          { label: L("Items affected"), value: String(totals.size) },
        ],
        sections: [
          {
            title: L("Summary by item"),
            columns: [
              { key: "item", header: L("Item") },
              { key: "inQty", header: L("Stock in"), format: "number" },
              { key: "outQty", header: L("Stock out"), format: "number" },
              { key: "stock", header: L("In stock now"), format: "number" },
              { key: "unit", header: L("Unit") },
            ],
            rows: [...totals.values()].map((t) => ({ ...t })),
          },
          {
            title: L("Movement log"),
            columns: [
              { key: "date", header: L("Date"), format: "date" },
              { key: "item", header: L("Item") },
              { key: "category", header: L("Category") },
              { key: "movement", header: L("Movement") },
              { key: "quantity", header: L("Quantity"), format: "number" },
              { key: "unit", header: L("Unit") },
              { key: "note", header: L("Note") },
            ],
            rows,
          },
        ],
      };
    }

    case "inventory": {
      const [fertilizers, items] = await Promise.all([
        prisma.fertilizer.findMany({ orderBy: { name: "asc" } }),
        prisma.inventoryItem.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
      ]);
      const toRow = (name: string, category: string, qty: number, reorder: number, unit: string): ReportRow => {
        const status = getStockStatus(qty, reorder);
        return {
          name,
          category,
          quantity: qty,
          reorder,
          unit,
          status: t.common.stockStatus[status],
          _highlight: status === "OUT" ? "danger" : status === "LOW" ? "warning" : null,
        };
      };
      const rows = [
        ...fertilizers.map((f) => toRow(f.name, t.reports.fertilizerCategory(t.common.fertilizerType[f.type]), f.currentStock, f.reorderLevel, f.unit)),
        ...items.map((i) => toRow(i.name, t.common.inventoryCategory[i.category], i.quantity, i.reorderLevel, i.unit)),
      ];
      return {
        ...base,
        summary: [
          { label: L("Items"), value: String(rows.length) },
          { label: L("Low stock"), value: String(rows.filter((r) => r._highlight === "warning").length) },
          { label: L("Out of stock"), value: String(rows.filter((r) => r._highlight === "danger").length) },
        ],
        sections: [
          {
            columns: [
              { key: "name", header: L("Item") },
              { key: "category", header: L("Category") },
              { key: "quantity", header: L("In stock"), format: "number" },
              { key: "reorder", header: L("Reorder level"), format: "number" },
              { key: "unit", header: L("Unit") },
              { key: "status", header: L("Status") },
            ],
            rows,
          },
        ],
        notes: [L("Highlighted items are low or out of stock and should be reordered.")],
      };
    }
  }
}

/** Query string for the report download links. */
export function reportQuery(params: {
  type: string;
  from: string;
  to: string;
  cropId?: string;
  batchId?: string;
  customer?: string;
  customerId?: string;
  category?: string;
}) {
  const q = new URLSearchParams({ type: params.type, from: params.from, to: params.to });
  if (params.cropId) q.set("cropId", params.cropId);
  if (params.batchId) q.set("batchId", params.batchId);
  if (params.customer) q.set("customer", params.customer);
  if (params.customerId) q.set("customerId", params.customerId);
  if (params.category) q.set("category", params.category);
  return q.toString();
}
