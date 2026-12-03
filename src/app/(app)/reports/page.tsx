import Link from "next/link";
import { CalendarRange, FileSpreadsheet, FileText, SlidersHorizontal } from "lucide-react";
import { getPeriodPresets, matchPreset } from "@/lib/report-periods";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { ReportView } from "@/components/report-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { cropLabel } from "@/lib/crops";
import { findNavItem } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";
import {
  REPORT_MODULES,
  buildReport,
  reportConfig,
  reportQuery,
  reportsForModule,
  resolveReportParams,
  type ReportParams,
} from "@/lib/reports";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { getBatchOptions } from "@/lib/batches";
import { getCustomerOptions } from "@/lib/customers";
import { printedByLabel, requireUser } from "@/lib/session";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getT()).reports.title };
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<ReportParams>;
}) {
  const params = await searchParams;
  const t = await getT();
  const r = t.reports;
  const { type, range, cropId, batchId, customer, customerId, category } = resolveReportParams(params);
  const [report, crops, batches, buyers] = await Promise.all([
    buildReport(params, printedByLabel(await requireUser(), t.locale), t.locale),
    prisma.crop.findMany({ orderBy: [{ status: "asc" }, { name: "asc" }] }),
    getBatchOptions(),
    getCustomerOptions(),
  ]);
  const filters = { cropId, batchId, customer, customerId, category };
  const query = reportQuery({ type, from: range.fromInput, to: range.toInput, ...filters });
  const cfg = reportConfig(type);
  const presets = getPeriodPresets();
  const activePreset = matchPreset(range.fromInput, range.toInput);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={r.title}
          description={r.description}
          actions={
            <>
              <PrintButton />
              <a href={`/api/reports/pdf?${query}`} className={buttonVariants({ variant: "gold" })}>
                <FileText /> {r.page.pdf}
              </a>
              <a href={`/api/reports/excel?${query}`} className={buttonVariants({ variant: "outline" })}>
                <FileSpreadsheet /> {r.page.excel}
              </a>
            </>
          }
        />

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {REPORT_MODULES.map((m) => {
            const Icon = findNavItem(`/${m.toLowerCase()}`)?.icon;
            const types = reportsForModule(m);
            const activeModule = types.includes(type);
            return (
              <div
                key={m}
                className={cn(
                  "animate-fade-up rounded-2xl border bg-white/95 p-4 shadow-soft transition hover:shadow-lift",
                  activeModule ? "border-gold-300 ring-2 ring-gold-200" : "border-gray-200/70",
                )}
              >
                <div className="mb-3 flex items-center gap-3">
                  {Icon && (
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-green-500 to-green-700 text-white shadow-md shadow-green-900/20">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                  )}
                  <p className="font-bold text-gray-900">{r.modules[m]}</p>
                </div>
                <ul className="space-y-1">
                  {types.map((t) => (
                    <li key={t}>
                      <Link
                        href={`/reports?${reportQuery({ type: t, from: range.fromInput, to: range.toInput })}`}
                        className={cn(
                          "block rounded-lg px-2.5 py-1.5 text-sm transition",
                          t === type
                            ? "bg-gradient-to-r from-green-600 to-green-700 font-semibold text-white"
                            : "text-gray-600 hover:bg-green-50 hover:text-green-800",
                        )}
                      >
                        {r.types[t]}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {!cfg.snapshot && (
          <div className="mb-6 animate-fade-up rounded-2xl border border-gray-200/70 bg-white/95 p-5 shadow-soft">
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-gold-200 to-gold-400 text-green-950">
                <CalendarRange className="h-5 w-5" />
              </span>
              <div className="leading-tight">
                <p className="text-sm font-bold text-gray-900">{r.page.period}</p>
                <p className="text-xs text-gray-500">{r.page.periodHint}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <Link
                  key={p.key}
                  href={`/reports?${reportQuery({ type, from: p.from, to: p.to, ...filters })}`}
                  className={cn(
                    "rounded-xl px-4 py-2 text-sm font-semibold transition",
                    activePreset?.key === p.key
                      ? "bg-gradient-to-b from-green-600 to-green-700 text-white shadow-md shadow-green-900/20"
                      : "bg-gray-50 text-gray-700 ring-1 ring-inset ring-gray-200 hover:bg-green-50 hover:text-green-800",
                  )}
                >
                  {r.presets[p.key as keyof typeof r.presets]}
                </Link>
              ))}
              <span
                className={cn(
                  "rounded-xl px-4 py-2 text-sm font-semibold",
                  activePreset ? "text-gray-400" : "bg-gold-100 text-gold-700 ring-1 ring-inset ring-gold-200",
                )}
              >
                {r.page.custom}
              </span>
            </div>
          </div>
        )}

        <form
          method="get"
          className="mb-6 flex animate-fade-up flex-wrap items-end gap-4 rounded-2xl border border-gray-200/70 bg-white/95 p-5 shadow-soft"
        >
          <div className="flex items-center gap-3 self-center pr-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-gold-200 to-gold-400 text-green-950">
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-gray-900">{r.page.options}</p>
              <p className="text-xs text-gray-500">{r.page.optionsHint}</p>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="type">{r.page.report}</Label>
            <Select id="type" name="type" defaultValue={type} className="w-72">
              {REPORT_MODULES.map((m) => (
                <optgroup key={m} label={r.modules[m]}>
                  {reportsForModule(m).map((t) => (
                    <option key={t} value={t}>
                      {r.types[t]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </div>
          {!cfg.snapshot && (
            <>
              <div className="flex flex-col gap-1">
                <Label htmlFor="from">{r.page.from}</Label>
                <Input id="from" name="from" type="date" defaultValue={range.fromInput} className="w-40" />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="to">{r.page.to}</Label>
                <Input id="to" name="to" type="date" defaultValue={range.toInput} className="w-40" />
              </div>
            </>
          )}
          {(cfg.usesCrop || cfg.usesBatch) && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="batchId">{r.page.batch}</Label>
              <Select id="batchId" name="batchId" defaultValue={batchId ?? ""} className="w-56">
                <option value="">{type === "batch-summary" ? r.page.compareBatches : r.page.allBatches}</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {cfg.usesCrop && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="cropId">{r.page.crop}</Label>
              <Select id="cropId" name="cropId" defaultValue={cropId ?? ""} className="w-56">
                <option value="">{r.page.allCrops}</option>
                {crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {cropLabel(c, t.locale)}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {cfg.usesCustomer && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="customerId">{r.page.customer}</Label>
              <Select id="customerId" name="customerId" defaultValue={customerId ?? ""} className="w-56">
                <option value="">{r.page.everyCustomer}</option>
                {buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {cfg.usesCustomer && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="customer">{r.page.soldTo}</Label>
              <Select id="customer" name="customer" defaultValue={customer ?? ""} className="w-52">
                <option value="">{r.page.allCustomers}</option>
                {(Object.keys(t.common.customerType) as (keyof typeof t.common.customerType)[]).map((c) => (
                  <option key={c} value={c}>
                    {t.common.customerType[c]}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {type === "expenses" && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="category">{r.page.category}</Label>
              <Select id="category" name="category" defaultValue={category ?? ""} className="w-48">
                <option value="">{r.page.allCategories}</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {t.common.expenseCategory[c.value].label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <Button type="submit">{r.page.generate}</Button>
        </form>
      </div>

      <ReportView report={report} />
    </>
  );
}
