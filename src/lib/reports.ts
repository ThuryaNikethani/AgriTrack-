import { endOfMonth, format, startOfDay, startOfYear, subYears } from "date-fns";
import { prisma } from "@/lib/prisma";
import { cropLabel } from "@/lib/crops";
import { parseDateRange, type DateRange } from "@/lib/date-range";
import type { CustomerType, ExpenseCategory } from "@prisma/client";
import { EXPENSE_CATEGORIES, expenseCategoryLabel } from "@/lib/expenses";
import { getCropProfitability, getFinancialSummary, getPeriodSeries } from "@/lib/finance";
import { getQuantity, getTiming, isCompleted, timingBadge, quantityBadge } from "@/lib/harvest";
import { customerTypeLabel } from "@/lib/sales";
import { getStockStatus, stockBadge } from "@/lib/stock";
import { enumLabel, toNumber } from "@/lib/utils";
import { formatLkr, type Report, type ReportColumn, type ReportRow } from "@/lib/report-format";
import { matchPreset } from "@/lib/report-periods";
import { getBatchSummaries, type BatchCropRow } from "@/lib/batches";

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
  sales: { label: "Sales Report", module: "Sales", daily: true, usesCrop: true },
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
  /** Sales report: VILLA / TEA_FACTORY / EXTERNAL */
  customer?: string;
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
    type === "sales" && CUSTOMER_TYPES.includes(params.customer as CustomerType)
      ? (params.customer as CustomerType)
      : undefined;
  const category =
    type === "expenses" && EXPENSE_CATEGORIES.some((c) => c.value === params.category)
      ? (params.category as ExpenseCategory)
      : undefined;
  return { type, range, cropId, batchId, customer, category };
}

function subtitle(range: DateRange, filters: string[] = []) {
  const sameDay = range.fromInput === range.toInput;
  const dates = sameDay
    ? format(range.from, "dd MMM yyyy")
    : `${format(range.from, "dd MMM yyyy")} - ${format(range.to, "dd MMM yyyy")}`;
  const preset = matchPreset(range.fromInput, range.toInput);
  const period = preset ? `${preset.label} (${dates})` : dates;
  return [period, ...filters].join(" | ");
}

/** Letterhead period: "November 2026", "2026", "23 November 2026" or a date range. */
function periodLabel(range: DateRange): string {
  const { from, to } = range;
  const sameDay = range.fromInput === range.toInput;
  if (sameDay) return format(from, "d MMMM yyyy");
  const fullMonth =
    from.getDate() === 1 &&
    from.getMonth() === to.getMonth() &&
    from.getFullYear() === to.getFullYear() &&
    to.getDate() === endOfMonth(from).getDate();
  if (fullMonth) return format(from, "MMMM yyyy");
  const fullYear =
    range.fromInput === `${from.getFullYear()}-01-01` && range.toInput === `${from.getFullYear()}-12-31`;
  if (fullYear) return format(from, "yyyy");
  return `${format(from, "d MMM yyyy")} - ${format(to, "d MMM yyyy")}`;
}

/** Current time in Sri Lanka, e.g. "23 Nov 2026 · 2:36 PM". */
function printedAt(): string {
  const tz = "Asia/Colombo";
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(now);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(now);
  return `${date} · ${time}`;
}

const sum = (rows: ReportRow[], key: string) => rows.reduce((s, r) => s + toNumber(r[key]), 0);

export async function buildReport(params: ReportParams, printedBy?: string): Promise<Report> {
  const { type, range, cropId, batchId, customer, category } = resolveReportParams(params);
  const [crop, batch] = await Promise.all([
    cropId ? prisma.crop.findUnique({ where: { id: cropId } }) : null,
    batchId ? prisma.batch.findUnique({ where: { id: batchId }, include: { crops: { select: { id: true } } } }) : null,
  ]);
  // One crop, the crops of one batch, or no crop filter.
  const cropFilter = cropId ?? (batch ? { in: batch.crops.map((c) => c.id) } : undefined);
  const filters = [
    batch ? `Batch: ${batch.name}` : null,
    crop ? `Crop: ${cropLabel(crop)}` : null,
    customer ? `Sold to: ${customerTypeLabel[customer]}` : null,
    category ? `Category: ${expenseCategoryLabel[category]}` : null,
  ].filter((f): f is string => f !== null);
  const snapshot = reportConfig(type).snapshot;
  const base = {
    type,
    title: REPORT_TYPES[type].label,
    subtitle: snapshot ? [`As at ${format(new Date(), "dd MMM yyyy")}`, ...filters].join(" | ") : subtitle(range, filters),
    period: snapshot ? `As at ${format(new Date(), "d MMMM yyyy")}` : periodLabel(range),
    filters,
    generatedAt: printedAt(),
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
        crop: cropLabel(c),
        status: enumLabel(c.status),
        planted: c.plantedDate.toISOString(),
        expectedHarvest: c.expectedHarvestDate.toISOString(),
        plants: c.plantedQuantity,
        expectedYield: c.expectedYieldKg,
      }));
      const usageRows: ReportRow[] = usages.map((u) => ({
        date: u.date.toISOString(),
        crop: cropLabel(u.crop),
        fertilizer: u.fertilizer.name,
        quantity: `${u.quantity} ${u.fertilizer.unit}`,
        notes: u.notes,
      }));
      return {
        ...base,
        summary: [
          { label: "Active crops", value: String(crops.filter((c) => c.status === "GROWING" || c.status === "HARVESTING").length) },
          { label: "Fertilizer applications", value: String(usages.length) },
          { label: "Harvests recorded", value: String(harvests) },
        ],
        sections: [
          {
            title: "Crops in the polytunnel",
            columns: [
              { key: "crop", header: "Crop" },
              { key: "status", header: "Status" },
              { key: "planted", header: "Planted", format: "date" },
              { key: "expectedHarvest", header: "Expected harvest", format: "date" },
              { key: "plants", header: "Plants", format: "number" },
              { key: "expectedYield", header: "Expected yield", format: "kg" },
            ],
            rows: cropRows,
          },
          {
            title: "Fertilizer applied",
            columns: [
              { key: "date", header: "Date", format: "date" },
              { key: "crop", header: "Crop" },
              { key: "fertilizer", header: "Fertilizer" },
              { key: "quantity", header: "Quantity" },
              { key: "notes", header: "Notes" },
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
          crop: cropLabel(h.crop),
          scheduled: h.scheduledDate.toISOString(),
          expected: h.expectedQuantityKg,
          harvested: h.actualDate?.toISOString() ?? null,
          actual: h.actualQuantityKg,
          variance: qty ? qty.variancePct : null,
          timing: timingBadge[timing.status].label(timing.days),
          quantity: qty ? quantityBadge[qty.status].label : null,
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
          { label: "Harvests", value: String(harvests.length) },
          { label: "Completed", value: String(completed.length) },
          { label: "Total harvested", value: `${sum(rows, "actual").toFixed(2)} kg` },
          { label: "Late / overdue", value: String(harvests.filter((h) => ["LATE", "OVERDUE"].includes(getTiming(h).status)).length) },
          { label: "Below target", value: String(harvests.filter((h) => getQuantity(h)?.status === "BELOW").length) },
        ],
        sections: [
          {
            columns: [
              { key: "crop", header: "Crop" },
              { key: "scheduled", header: "Scheduled", format: "date" },
              { key: "expected", header: "Expected", format: "kg" },
              { key: "harvested", header: "Harvested on", format: "date" },
              { key: "actual", header: "Actual", format: "kg" },
              { key: "variance", header: "Variance", format: "percent" },
              { key: "timing", header: "Timing" },
              { key: "quantity", header: "Quantity status" },
            ],
            rows,
            totals: { crop: "Total", expected: sum(rows, "expected"), actual: sum(rows, "actual") },
          },
        ],
        notes: ["Highlighted rows: overdue, late or below the expected quantity."],
      };
    }

    case "sales": {
      const sales = await prisma.sale.findMany({
        where: { saleDate: dates, cropId: cropFilter, customerType: customer },
        include: { crop: true },
        orderBy: { saleDate: "asc" },
      });
      const rows: ReportRow[] = sales.map((s) => ({
        date: s.saleDate.toISOString(),
        crop: cropLabel(s.crop),
        quantity: s.quantityKg,
        unitPrice: toNumber(s.unitPrice),
        total: toNumber(s.totalAmount),
        customer: customerTypeLabel[s.customerType] + (s.customerName ? ` (${s.customerName})` : ""),
      }));
      const byType = (t: string) =>
        sales.filter((s) => s.customerType === t).reduce((a, s) => a + toNumber(s.totalAmount), 0);
      return {
        ...base,
        summary: [
          { label: "Total revenue", value: formatLkr(sum(rows, "total")) },
          { label: "Quantity sold", value: `${sum(rows, "quantity").toFixed(2)} kg` },
          { label: "Villa", value: formatLkr(byType("VILLA")) },
          { label: "Tea Factory", value: formatLkr(byType("TEA_FACTORY")) },
          { label: "External", value: formatLkr(byType("EXTERNAL")) },
        ],
        sections: [
          {
            columns: [
              { key: "date", header: "Date", format: "date" },
              { key: "crop", header: "Vegetable" },
              { key: "quantity", header: "Quantity", format: "kg" },
              { key: "unitPrice", header: "Unit price", format: "currency" },
              { key: "total", header: "Total", format: "currency" },
              { key: "customer", header: "Sold to" },
            ],
            rows,
            totals: { date: "Total", quantity: sum(rows, "quantity"), total: sum(rows, "total") },
          },
        ],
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
        category: expenseCategoryLabel[e.category],
        description: e.description,
        crop: e.crop ? cropLabel(e.crop) : "General",
        amount: toNumber(e.amount),
      }));
      const categories = [...new Set(rows.map((r) => String(r.category)))];
      return {
        ...base,
        summary: [
          { label: "Total expenses", value: formatLkr(sum(rows, "amount")) },
          ...categories.map((c) => ({
            label: c,
            value: formatLkr(sum(rows.filter((r) => r.category === c), "amount")),
          })),
        ],
        sections: [
          {
            columns: [
              { key: "date", header: "Date", format: "date" },
              { key: "category", header: "Category" },
              { key: "description", header: "Description" },
              { key: "crop", header: "Crop" },
              { key: "amount", header: "Amount", format: "currency" },
            ],
            rows,
            totals: { date: "Total", amount: sum(rows, "amount") },
          },
        ],
      };
    }

    case "monthly-financial":
    case "annual-financial": {
      const g = type === "monthly-financial" ? "month" : "year";
      const [series, summary] = await Promise.all([
        getPeriodSeries(range.from, range.to, g),
        getFinancialSummary(range.from, range.to),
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
          { label: "Total revenue", value: formatLkr(summary.totalRevenue) },
          { label: "Total expenses", value: formatLkr(summary.totalExpenses) },
          { label: summary.netProfit >= 0 ? "Net profit" : "Net loss", value: formatLkr(summary.netProfit) },
        ],
        sections: [
          {
            title: g === "month" ? "Monthly summary" : "Annual summary",
            columns: [
              { key: "period", header: g === "month" ? "Month" : "Year" },
              { key: "revenue", header: "Income", format: "currency" },
              { key: "expenses", header: "Expenses", format: "currency" },
              { key: "profit", header: "Net profit / loss", format: "currency" },
            ],
            rows,
            totals: {
              period: "Total",
              revenue: summary.totalRevenue,
              expenses: summary.totalExpenses,
              profit: summary.netProfit,
            },
          },
          {
            title: "Income by customer",
            columns: [
              { key: "label", header: "Customer" },
              { key: "quantityKg", header: "Quantity", format: "kg" },
              { key: "revenue", header: "Income", format: "currency" },
            ],
            rows: summary.revenueByCustomer.map((r) => ({ label: r.label, quantityKg: r.quantityKg, revenue: r.revenue })),
          },
          {
            title: "Expenses by category",
            columns: [
              { key: "label", header: "Category" },
              { key: "amount", header: "Amount", format: "currency" },
            ],
            rows: summary.expenseByCategory.map((e) => ({ label: e.label, amount: e.amount })),
          },
        ],
        notes: ["Highlighted periods made a loss."],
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
          crop: cropLabel(c),
          status: enumLabel(c.status),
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
          { label: "Crops", value: String(rows.length) },
          { label: "Total harvested", value: `${sum(rows, "harvested").toFixed(2)} kg` },
          { label: "Total revenue", value: formatLkr(sum(rows, "revenue")) },
          { label: "Total crop profit", value: formatLkr(sum(rows, "profit")) },
        ],
        sections: [
          {
            columns: [
              { key: "crop", header: "Crop" },
              { key: "status", header: "Status" },
              { key: "expectedYield", header: "Expected yield", format: "kg" },
              { key: "harvested", header: "Harvested", format: "kg" },
              { key: "achievement", header: "Yield achieved", format: "percent" },
              { key: "onTime", header: "On-time harvests", format: "percent" },
              { key: "below", header: "Below target", format: "number" },
              { key: "revenue", header: "Revenue", format: "currency" },
              { key: "profit", header: "Profit / loss", format: "currency" },
            ],
            rows,
          },
        ],
        notes: ["Highlighted crops had below-target harvests or made a loss."],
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
        type: enumLabel(u.fertilizer.type),
        crop: cropLabel(u.crop),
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
          { label: "Applications", value: String(usages.length) },
          { label: "Fertilizer types used", value: String(totals.size) },
        ],
        sections: [
          {
            title: "Usage by fertilizer",
            columns: [
              { key: "name", header: "Fertilizer" },
              { key: "uses", header: "Applications", format: "number" },
              { key: "quantity", header: "Total used", format: "number" },
              { key: "unit", header: "Unit" },
            ],
            rows: [...totals.values()].map((t) => ({ ...t })),
          },
          {
            title: "Usage log",
            columns: [
              { key: "date", header: "Date", format: "date" },
              { key: "fertilizer", header: "Fertilizer" },
              { key: "type", header: "Type" },
              { key: "crop", header: "Crop" },
              { key: "quantity", header: "Quantity", format: "number" },
              { key: "unit", header: "Unit" },
            ],
            rows,
          },
        ],
      };
    }

    case "profit-loss": {
      const summary = await getFinancialSummary(range.from, range.to);
      const rows: ReportRow[] = [
        ...summary.revenueByCustomer.map((r) => ({ section: "Income", item: `Sales - ${r.label}`, amount: r.revenue })),
        { section: "Income", item: "Total income", amount: summary.totalRevenue, _highlight: null },
        ...summary.expenseByCategory.map((e) => ({ section: "Expenses", item: e.label, amount: e.amount })),
        { section: "Expenses", item: "Total expenses", amount: summary.totalExpenses },
        {
          section: "Result",
          item: summary.netProfit >= 0 ? "Net profit" : "Net loss",
          amount: summary.netProfit,
          _highlight: summary.netProfit < 0 ? "danger" : null,
        },
      ];
      return {
        ...base,
        summary: [
          { label: "Total income", value: formatLkr(summary.totalRevenue) },
          { label: "Total expenses", value: formatLkr(summary.totalExpenses) },
          { label: summary.netProfit >= 0 ? "Net profit" : "Net loss", value: formatLkr(summary.netProfit) },
          { label: "Profit margin", value: summary.margin == null ? "-" : `${summary.margin}%` },
        ],
        sections: [
          {
            columns: [
              { key: "section", header: "Section" },
              { key: "item", header: "Item" },
              { key: "amount", header: "Amount", format: "currency" },
            ],
            rows,
          },
        ],
        notes: ["Net Profit = Total Revenue - Total Expenses"],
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
          status: b.active ? "Active" : "Finished",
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
            { label: "Batches", value: String(rows.length) },
            { label: "Total harvested", value: `${sum(rows, "harvested").toFixed(2)} kg` },
            { label: "Total revenue", value: formatLkr(sum(rows, "revenue")) },
            { label: "Total profit", value: formatLkr(sum(rows, "profit")) },
          ],
          sections: [
            {
              columns: [
                { key: "batch", header: "Batch" },
                { key: "started", header: "Started", format: "date" },
                { key: "ends", header: "Ends", format: "date" },
                { key: "status", header: "Status" },
                { key: "crops", header: "Crops", format: "number" },
                { key: "plants", header: "Plants", format: "number" },
                { key: "harvested", header: "Harvested", format: "kg" },
                { key: "expected", header: "Expected", format: "kg" },
                { key: "revenue", header: "Revenue", format: "currency" },
                { key: "costs", header: "Costs", format: "currency" },
                { key: "profit", header: "Profit / loss", format: "currency" },
              ],
              rows,
              totals: {
                batch: "Total",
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
          notes: ["Choose a batch to see each of its crops. Highlighted batches made a loss."],
        };
      }

      const b = batches[0];
      const toRow = (c: BatchCropRow): ReportRow => ({
        crop: cropLabel(c),
        planted: c.plantedDate.toISOString(),
        every: c.harvestIntervalDays,
        harvests: c.harvestIntervalDays ? `${c.harvestsDone} of ~${c.harvestsPlanned}` : String(c.harvestsDone),
        seasonEnd: c.seasonEndDate?.toISOString() ?? null,
        expected: c.expectedYieldKg,
        harvested: c.harvestedKg,
        achievement: c.expectedYieldKg > 0 ? (c.harvestedKg / c.expectedYieldKg) * 100 : null,
        revenue: c.revenue,
        costs: c.totalCost,
        profit: c.profit,
        status: enumLabel(c.status),
        _highlight: c.profit < 0 ? "danger" : null,
      });
      const moneyColumns: ReportColumn[] = [
        { key: "revenue", header: "Revenue", format: "currency" },
        { key: "costs", header: "Costs", format: "currency" },
        { key: "profit", header: "Profit / loss", format: "currency" },
        { key: "status", header: "Status" },
      ];
      const totalsOf = (rows: ReportRow[]) => ({
        crop: "Total",
        expected: sum(rows, "expected"),
        harvested: sum(rows, "harvested"),
        revenue: sum(rows, "revenue"),
        costs: sum(rows, "costs"),
        profit: sum(rows, "profit"),
      });
      const repeated = b?.repeated.map(toRow) ?? [];
      const single = b?.single.map(toRow) ?? [];
      const ends = b?.endDate ? format(b.endDate, "dd MMM yyyy") : "ongoing";
      return {
        ...base,
        summary: b
          ? [
              { label: "Period", value: `${format(b.startDate, "dd MMM yyyy")} - ${ends}` },
              { label: "Crops", value: `${b.totals.crops} (${b.repeated.length} repeated, ${b.single.length} single)` },
              { label: "Plants", value: String(b.totals.plants) },
              { label: "Harvested", value: `${b.totals.harvestedKg.toFixed(2)} of ${b.totals.expectedKg.toFixed(2)} kg` },
              { label: "Revenue", value: formatLkr(b.totals.revenue) },
              { label: b.totals.profit >= 0 ? "Profit" : "Loss", value: formatLkr(b.totals.profit) },
            ]
          : [],
        sections: [
          {
            title: "Repeated harvest crops",
            columns: [
              { key: "crop", header: "Crop" },
              { key: "every", header: "Every (days)", format: "number" },
              { key: "harvests", header: "Harvests" },
              { key: "seasonEnd", header: "Season ends", format: "date" },
              { key: "expected", header: "Expected", format: "kg" },
              { key: "harvested", header: "Harvested", format: "kg" },
              { key: "achievement", header: "Achieved", format: "percent" },
              ...moneyColumns,
            ],
            rows: repeated,
            totals: totalsOf(repeated),
          },
          {
            title: "Single harvest crops",
            columns: [
              { key: "crop", header: "Crop" },
              { key: "planted", header: "Planted", format: "date" },
              { key: "harvests", header: "Harvests" },
              { key: "expected", header: "Expected", format: "kg" },
              { key: "harvested", header: "Harvested", format: "kg" },
              { key: "achievement", header: "Achieved", format: "percent" },
              ...moneyColumns,
            ],
            rows: single,
            totals: totalsOf(single),
          },
        ],
        notes: ["Costs are direct expenses plus the estimated fertilizer cost. Highlighted crops made a loss."],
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
          crop: c.name,
          scientificName: c.scientificName,
          variety: c.variety,
          bed: c.bedLocation,
          planted: c.plantedDate.toISOString(),
          expectedHarvest: c.expectedHarvestDate.toISOString(),
          plants: c.plantedQuantity,
          expectedYield: c.expectedYieldKg,
          harvested,
          progress: c.expectedYieldKg > 0 ? (harvested / c.expectedYieldKg) * 100 : null,
          status: enumLabel(c.status),
          _highlight: c.status === "FAILED" ? "danger" : null,
        };
      });
      const count = (s: string) => crops.filter((c) => c.status === s).length;
      return {
        ...base,
        summary: [
          { label: "Crops", value: String(crops.length) },
          { label: "Growing", value: String(count("GROWING")) },
          { label: "Harvesting", value: String(count("HARVESTING")) },
          { label: "Completed", value: String(count("COMPLETED")) },
          { label: "Total plants", value: String(crops.reduce((s, c) => s + c.plantedQuantity, 0)) },
          { label: "Total harvested", value: `${sum(rows, "harvested").toFixed(2)} kg` },
        ],
        sections: [
          {
            columns: [
              { key: "crop", header: "Vegetable" },
              { key: "scientificName", header: "Scientific name" },
              { key: "variety", header: "Variety" },
              { key: "bed", header: "Bed" },
              { key: "planted", header: "Planted", format: "date" },
              { key: "expectedHarvest", header: "Expected harvest", format: "date" },
              { key: "plants", header: "Plants", format: "number" },
              { key: "expectedYield", header: "Expected yield", format: "kg" },
              { key: "harvested", header: "Harvested", format: "kg" },
              { key: "progress", header: "Progress", format: "percent" },
              { key: "status", header: "Status" },
            ],
            rows,
            totals: {
              crop: "Total",
              plants: sum(rows, "plants"),
              expectedYield: sum(rows, "expectedYield"),
              harvested: sum(rows, "harvested"),
            },
          },
        ],
        notes: ["Includes crops planted in the period and all crops still growing or harvesting."],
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
          type: enumLabel(f.type),
          purchased: purchases.filter((p) => p.fertilizerId === f.id).reduce((s, p) => s + p.quantity, 0),
          used: f.usages.reduce((s, u) => s + u.quantity, 0),
          stock: f.currentStock,
          reorder: f.reorderLevel,
          unit: f.unit,
          status: stockBadge[status].label,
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
          { label: "Fertilizer types", value: String(fertilizers.length) },
          { label: "Purchases", value: String(purchases.length) },
          { label: "Purchase cost", value: formatLkr(sum(purchaseRows, "cost")) },
          { label: "To reorder", value: String(stockRows.filter((r) => r._highlight).length) },
        ],
        sections: [
          {
            title: "Stock position",
            columns: [
              { key: "name", header: "Fertilizer" },
              { key: "type", header: "Type" },
              { key: "purchased", header: "Purchased", format: "number" },
              { key: "used", header: "Used", format: "number" },
              { key: "stock", header: "In stock now", format: "number" },
              { key: "reorder", header: "Reorder level", format: "number" },
              { key: "unit", header: "Unit" },
              { key: "status", header: "Status" },
            ],
            rows: stockRows,
          },
          {
            title: "Purchases",
            columns: [
              { key: "date", header: "Date", format: "date" },
              { key: "fertilizer", header: "Fertilizer" },
              { key: "quantity", header: "Quantity", format: "number" },
              { key: "unit", header: "Unit" },
              { key: "unitCost", header: "Unit cost", format: "currency" },
              { key: "cost", header: "Total cost", format: "currency" },
            ],
            rows: purchaseRows,
            totals: { date: "Total", cost: sum(purchaseRows, "cost") },
          },
        ],
        notes: ["Purchased and used quantities are for the selected period. Highlighted fertilizers need reordering."],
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
        category: enumLabel(m.item.category),
        movement: m.type === "IN" ? "Stock in" : "Stock out",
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
          { label: "Movements", value: String(movements.length) },
          { label: "Stock in", value: String(movements.filter((m) => m.type === "IN").length) },
          { label: "Stock out", value: String(movements.filter((m) => m.type === "OUT").length) },
          { label: "Items affected", value: String(totals.size) },
        ],
        sections: [
          {
            title: "Summary by item",
            columns: [
              { key: "item", header: "Item" },
              { key: "inQty", header: "Stock in", format: "number" },
              { key: "outQty", header: "Stock out", format: "number" },
              { key: "stock", header: "In stock now", format: "number" },
              { key: "unit", header: "Unit" },
            ],
            rows: [...totals.values()].map((t) => ({ ...t })),
          },
          {
            title: "Movement log",
            columns: [
              { key: "date", header: "Date", format: "date" },
              { key: "item", header: "Item" },
              { key: "category", header: "Category" },
              { key: "movement", header: "Movement" },
              { key: "quantity", header: "Quantity", format: "number" },
              { key: "unit", header: "Unit" },
              { key: "note", header: "Note" },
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
          status: stockBadge[status].label,
          _highlight: status === "OUT" ? "danger" : status === "LOW" ? "warning" : null,
        };
      };
      const rows = [
        ...fertilizers.map((f) => toRow(f.name, `Fertilizer (${enumLabel(f.type)})`, f.currentStock, f.reorderLevel, f.unit)),
        ...items.map((i) => toRow(i.name, enumLabel(i.category), i.quantity, i.reorderLevel, i.unit)),
      ];
      return {
        ...base,
        summary: [
          { label: "Items", value: String(rows.length) },
          { label: "Low stock", value: String(rows.filter((r) => r._highlight === "warning").length) },
          { label: "Out of stock", value: String(rows.filter((r) => r._highlight === "danger").length) },
        ],
        sections: [
          {
            columns: [
              { key: "name", header: "Item" },
              { key: "category", header: "Category" },
              { key: "quantity", header: "In stock", format: "number" },
              { key: "reorder", header: "Reorder level", format: "number" },
              { key: "unit", header: "Unit" },
              { key: "status", header: "Status" },
            ],
            rows,
          },
        ],
        notes: ["Highlighted items are low or out of stock and should be reordered."],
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
  category?: string;
}) {
  const q = new URLSearchParams({ type: params.type, from: params.from, to: params.to });
  if (params.cropId) q.set("cropId", params.cropId);
  if (params.batchId) q.set("batchId", params.batchId);
  if (params.customer) q.set("customer", params.customer);
  if (params.category) q.set("category", params.category);
  return q.toString();
}
