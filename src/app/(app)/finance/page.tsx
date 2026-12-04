import Link from "next/link";
import { startOfMonth, startOfYear, subDays, subMonths, subYears } from "date-fns";
import { Percent, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { FilterTabs } from "@/components/filter-tabs";
import { StatCard } from "@/components/stat-card";
import { DateRangeFilter } from "@/components/date-range-filter";
import { BreakdownPie, CropProfitChart, IncomeExpenseChart } from "@/components/charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { cropLabel } from "@/lib/crops";
import { parseDateRange } from "@/lib/date-range";
import { getCropProfitability, getFinancialSummary, getPeriodSeries, type Granularity } from "@/lib/finance";
import { cn } from "@/lib/utils";
import { cropName } from "@/lib/vegetables";
import { getT } from "@/i18n/server";
import { getPaymentsReceived, getTotalOutstanding } from "@/lib/customers";
import { HandCoins, WalletCards } from "lucide-react";

export async function generateMetadata() {
  return { title: (await getT()).finance.title };
}

const VIEWS: Record<Granularity, { defaultFrom: () => Date }> = {
  day: { defaultFrom: () => subDays(new Date(), 29) },
  month: { defaultFrom: () => startOfMonth(subMonths(new Date(), 11)) },
  year: { defaultFrom: () => startOfYear(subYears(new Date(), 4)) },
};

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const view: Granularity = params.view && params.view in VIEWS ? (params.view as Granularity) : "month";
  const range = parseDateRange(params, VIEWS[view].defaultFrom());
  const rangeQuery = new URLSearchParams({ from: range.fromInput, to: range.toInput }).toString();
  const t = await getT();
  const c = t.finance;
  const formatCurrency = t.fmt.currency;

  const [series, summary, crops, received, outstanding] = await Promise.all([
    getPeriodSeries(range.from, range.to, view, t.locale),
    getFinancialSummary(range.from, range.to, t.locale),
    getCropProfitability({ from: range.from, to: range.to }),
    getPaymentsReceived(range.from, range.to),
    getTotalOutstanding(),
  ]);

  const activeCrops = crops
    .filter((crop) => crop.revenue > 0 || crop.totalCost > 0)
    .sort((a, b) => b.profit - a.profit)
    .map((crop) => ({ ...crop, name: cropName(crop.name, t.locale) }));
  const best = activeCrops[0];

  return (
    <>
      <PageHeader
        title={c.title}
        description={c.description}
      />

      <FilterTabs
        className="mb-4"
        tabs={(Object.keys(VIEWS) as Granularity[]).map((v) => ({
          href: `/finance?view=${v}`,
          label: c.views[v],
          active: view === v,
        }))}
      />

      <DateRangeFilter from={range.fromInput} to={range.toInput} hidden={{ view }} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={c.stats.revenue} value={formatCurrency(summary.totalRevenue)} icon={TrendingUp} href={`/sales?${rangeQuery}#sales-list`} />
        <StatCard
          label={c.stats.expenses}
          value={formatCurrency(summary.totalExpenses)}
          icon={TrendingDown}
          tone="red"
          href={`/expenses?${rangeQuery}#expense-list`}
        />
        <StatCard
          label={summary.netProfit >= 0 ? c.stats.netProfit : c.stats.netLoss}
          value={formatCurrency(summary.netProfit)}
          icon={Wallet}
          tone={summary.netProfit >= 0 ? "sky" : "red"}
          hint={c.stats.formula}
        />
        <StatCard
          label={c.stats.margin}
          value={summary.margin == null ? "-" : `${summary.margin}%`}
          icon={Percent}
          tone="gray"
          hint={best ? c.stats.mostProfitable(best.name) : undefined}
        />
        <StatCard label={c.stats.received} value={formatCurrency(received)} hint={c.stats.receivedHint} icon={HandCoins} tone="green" />
        <StatCard
          label={c.stats.toCollect}
          value={formatCurrency(outstanding)}
          hint={c.stats.toCollectHint}
          icon={WalletCards}
          tone={outstanding > 0 ? "red" : "gray"}
          href="/customers#customer-list"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{c.incomeTitle[view]}</CardTitle>
          </CardHeader>
          <CardContent>
            <IncomeExpenseChart data={series} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{c.byCustomer}</CardTitle>
          </CardHeader>
          <CardContent>
            <BreakdownPie data={summary.revenueByCustomer.map((r) => ({ label: r.label, value: r.revenue }))} />
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{c.cropProfit}</CardTitle>
          </CardHeader>
          <CardContent>
            {activeCrops.length > 0 ? (
              <CropProfitChart data={activeCrops} />
            ) : (
              <p className="py-16 text-center text-sm text-gray-500">{c.cropProfitEmpty}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{c.byCategory}</CardTitle>
          </CardHeader>
          <CardContent>
            <BreakdownPie data={summary.expenseByCategory.map((e) => ({ label: e.label, value: e.amount }))} />
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>{c.detailsTitle}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.cols.crop}</TH>
                <TH className="text-right">{c.cols.villa}</TH>
                <TH className="text-right">{c.cols.other}</TH>
                <TH className="text-right">{c.cols.direct}</TH>
                <TH className="text-right">{c.cols.fertilizer}</TH>
                <TH className="text-right">{c.cols.profit}</TH>
                <TH className="text-right">{c.cols.margin}</TH>
              </tr>
            </THead>
            <TBody>
              {activeCrops.length === 0 && <EmptyRow colSpan={7} />}
              {activeCrops.map((crop) => (
                <TR key={crop.cropId}>
                  <TD>
                    <Link href={`/crops/${crop.cropId}`} className="text-green-700 hover:underline">
                      {cropLabel(crop, t.locale)}
                    </Link>
                  </TD>
                  <TD className="text-right">{formatCurrency(crop.villaRevenue)}</TD>
                  <TD className="text-right">{formatCurrency(crop.externalRevenue)}</TD>
                  <TD className="text-right">{formatCurrency(crop.directExpenses)}</TD>
                  <TD className="text-right">{formatCurrency(crop.fertilizerCost)}</TD>
                  <TD className={cn("text-right font-medium", crop.profit < 0 ? "text-red-600" : "text-green-700")}>
                    {formatCurrency(crop.profit)}
                  </TD>
                  <TD className="text-right">{crop.margin == null ? "-" : `${crop.margin}%`}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <p className="px-5 py-3 text-xs text-gray-500">
            {c.note}
          </p>
        </Card>
      </div>
    </>
  );
}
