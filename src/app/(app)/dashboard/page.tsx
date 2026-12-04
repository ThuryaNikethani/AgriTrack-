import Link from "next/link";
import { addDays, endOfMonth, startOfMonth, subMonths } from "date-fns";
import { AlertTriangle, Building2, PackageX, Sprout, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { DashboardHero } from "@/components/dashboard-hero";
import { CropAvatar, CropCell } from "@/components/crop-avatar";
import { requireUser } from "@/lib/session";
import { StatCard } from "@/components/stat-card";
import { HarvestBarChart, IncomeExpenseChart } from "@/components/charts";
import { HarvestQuantityBadge, HarvestTimingBadge } from "@/components/harvest-badges";
import { StockBadge } from "@/components/stock-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getFinancialSummary, getPeriodSeries } from "@/lib/finance";
import { getQuantity, getTiming, harvestRowClass, HARVEST_RULES } from "@/lib/harvest";
import { getStockStatus } from "@/lib/stock";
import { startOfToday, toDateInput } from "@/lib/utils";
import { cropName } from "@/lib/vegetables";
import { getT } from "@/i18n/server";
import { getPaymentsReceived, saleBalance } from "@/lib/customers";
import { WalletCards } from "lucide-react";

export async function generateMetadata() {
  return { title: (await getT()).dashboard.title };
}

export default async function DashboardPage() {
  const user = await requireUser();
  const t = await getT();
  const d = t.dashboard;
  const { currency: formatCurrency, date: formatDate, kg: formatKg, number: formatNumber } = t.fmt;
  const now = new Date();
  const today = startOfToday();
  const monthStart = startOfMonth(now);

  const [activeCrops, attentionHarvests, recentCompleted, fertilizers, items, recentSales, month, series, receivedMonth, allSales] =
    await Promise.all([
      prisma.crop.findMany({
        where: { status: { in: ["GROWING", "HARVESTING"] } },
        include: { harvests: { select: { expectedQuantityKg: true, actualQuantityKg: true, actualDate: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.harvest.findMany({
        where: {
          actualDate: null,
          scheduledDate: { lte: addDays(today, HARVEST_RULES.dueSoonDays) },
          crop: { status: { in: ["GROWING", "HARVESTING"] } },
        },
        include: { crop: { select: { id: true, name: true, bedLocation: true } } },
        orderBy: { scheduledDate: "asc" },
      }),
      prisma.harvest.findMany({
        where: { actualDate: { not: null } },
        include: { crop: { select: { id: true, name: true } } },
        orderBy: { actualDate: "desc" },
        take: 5,
      }),
      prisma.fertilizer.findMany(),
      prisma.inventoryItem.findMany(),
      prisma.sale.findMany({
        take: 5,
        orderBy: { saleDate: "desc" },
        include: { crop: { select: { name: true } } },
      }),
      getFinancialSummary(monthStart, endOfMonth(now)),
      getPeriodSeries(startOfMonth(subMonths(now, 5)), now, "month", t.locale),
      getPaymentsReceived(monthStart, endOfMonth(now)),
      prisma.sale.findMany({ select: { totalAmount: true, payments: { select: { amount: true } } } }),
    ]);
  const owed = allSales.map(saleBalance).filter((b) => b.balance > 0);
  const toCollect = owed.reduce((s, b) => s + b.balance, 0);

  const overdue = attentionHarvests.filter((h) => getTiming(h).status === "OVERDUE");
  const dueSoon = attentionHarvests.filter((h) => getTiming(h).status === "DUE_SOON");
  const belowTarget = recentCompleted.filter((h) => getQuantity(h)?.status === "BELOW");

  // This month, for the sales and expenses lists the money cards open.
  const monthQuery = new URLSearchParams({ from: toDateInput(monthStart), to: toDateInput(now) }).toString();

  const lowStock = [
    ...fertilizers.map((f) => ({
      id: f.id,
      name: f.name,
      kind: d.reorder.fertilizer,
      quantity: f.currentStock,
      reorderLevel: f.reorderLevel,
      unit: f.unit,
      href: `/fertilizers/${f.id}`,
    })),
    ...items.map((i) => ({
      id: i.id,
      name: i.name,
      kind: d.reorder.inventory,
      quantity: i.quantity,
      reorderLevel: i.reorderLevel,
      unit: i.unit,
      href: "/inventory",
    })),
  ].filter((s) => getStockStatus(s.quantity, s.reorderLevel) !== "OK");

  const harvestChart = activeCrops.map((c) => ({
    name: cropName(c.name, t.locale),
    expected: Math.round(c.harvests.reduce((s, h) => s + (h.actualDate ? h.expectedQuantityKg : 0), 0) * 100) / 100,
    actual: Math.round(c.harvests.reduce((s, h) => s + (h.actualQuantityKg ?? 0), 0) * 100) / 100,
  }));

  return (
    <>
      <DashboardHero name={user.name ?? "there"} alerts={overdue.length + dueSoon.length + lowStock.length} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={d.stats.activeCrops} value={activeCrops.length} icon={Sprout} href="/crops" />
        <StatCard
          label={d.stats.overdueHarvests}
          value={overdue.length}
          icon={AlertTriangle}
          tone={overdue.length ? "red" : "gray"}
          hint={d.stats.dueNext(dueSoon.length, HARVEST_RULES.dueSoonDays)}
          href="/harvests?filter=overdue#harvest-list"
        />
        <StatCard
          label={d.stats.belowTarget}
          value={belowTarget.length}
          icon={TrendingDown}
          tone={belowTarget.length ? "red" : "gray"}
          hint={d.stats.inLast5}
          href="/harvests?filter=issues#harvest-list"
        />
        <StatCard
          label={d.stats.stockToReorder}
          value={lowStock.length}
          icon={PackageX}
          tone={lowStock.length ? "amber" : "gray"}
          hint={d.stats.fertilizerSupplies}
          href="/inventory?stock=reorder#stock-list"
        />
        <StatCard
          label={d.stats.revenueMonth}
          value={formatCurrency(month.totalRevenue)}
          hint={d.stats.receivedMonth(formatCurrency(receivedMonth))}
          icon={TrendingUp}
          tone="gold"
          href={`/sales?${monthQuery}#sales-list`}
        />
        <StatCard
          label={d.stats.expensesMonth}
          value={formatCurrency(month.totalExpenses)}
          icon={TrendingDown}
          tone="red"
          href={`/expenses?${monthQuery}#expense-list`}
        />
        <StatCard
          label={month.netProfit >= 0 ? d.stats.profitMonth : d.stats.lossMonth}
          value={formatCurrency(month.netProfit)}
          icon={Wallet}
          tone={month.netProfit >= 0 ? "sky" : "red"}
          href="/finance"
        />
        <StatCard
          label={d.stats.toCollect}
          value={formatCurrency(toCollect)}
          icon={WalletCards}
          tone={toCollect > 0 ? "red" : "gray"}
          hint={d.stats.toCollectHint(owed.length)}
          href="/customers#customer-list"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              {d.attentionCard.title}
              <Link href="/harvests?filter=pending" className="text-sm font-normal text-green-700 hover:underline">
                {t.common.actions.viewAll}
              </Link>
            </CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{t.common.words.crop}</TH>
                <TH>{d.attentionCard.scheduled}</TH>
                <TH>{d.attentionCard.expected}</TH>
                <TH>{t.common.words.status}</TH>
                <TH />
              </tr>
            </THead>
            <TBody>
              {attentionHarvests.length === 0 && <EmptyRow colSpan={5} message={d.attentionCard.empty} />}
              {attentionHarvests.map((h) => (
                <TR key={h.id} className={harvestRowClass(h)}>
                  <TD>
                    <CropCell id={h.crop.id} name={h.crop.name} sub={h.crop.bedLocation} />
                  </TD>
                  <TD>{formatDate(h.scheduledDate)}</TD>
                  <TD>{formatKg(h.expectedQuantityKg)}</TD>
                  <TD>
                    <HarvestTimingBadge harvest={h} />
                  </TD>
                  <TD>
                    <Link href={`/harvests/${h.id}/record`} className="text-sm text-green-700 hover:underline">
                      {t.common.actions.record}
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              {d.reorder.title}
              <Link href="/inventory" className="text-sm font-normal text-green-700 hover:underline">
                {d.reorder.link}
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {lowStock.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">{d.reorder.allFine}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {lowStock.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link href={s.href} className="text-sm font-medium text-gray-900 hover:underline">
                        {s.name}
                      </Link>
                      <p className="text-xs text-gray-500">
                        {s.kind} - {d.reorder.left(formatNumber(s.quantity), s.unit)}
                      </p>
                    </div>
                    <StockBadge quantity={s.quantity} reorderLevel={s.reorderLevel} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{d.incomeChart}</CardTitle>
          </CardHeader>
          <CardContent>
            <IncomeExpenseChart data={series} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{d.recentHarvests.title}</CardTitle>
          </CardHeader>
          <CardContent>
            {recentCompleted.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">{d.recentHarvests.empty}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {recentCompleted.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <CropAvatar name={h.crop.name} size="sm" />
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{cropName(h.crop.name, t.locale)}</p>
                        <p className="text-xs text-gray-500">
                          {formatDate(h.actualDate)} - {formatKg(h.actualQuantityKg)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <HarvestTimingBadge harvest={h} />
                      <HarvestQuantityBadge harvest={h} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{d.harvestChart.title}</CardTitle>
          </CardHeader>
          <CardContent>
            {harvestChart.length > 0 ? (
              <HarvestBarChart data={harvestChart} />
            ) : (
              <p className="py-16 text-center text-sm text-gray-500">{d.harvestChart.empty}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              {d.recentSales.title}
              <Link href="/sales" className="text-sm font-normal text-green-700 hover:underline">
                {d.recentSales.link}
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentSales.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">{d.recentSales.empty}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {recentSales.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <CropAvatar name={s.crop.name} size="sm" />
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          {cropName(s.crop.name, t.locale)} - {formatKg(s.quantityKg)}
                        </p>
                        <p className="text-xs text-gray-500">
                          {formatDate(s.saleDate)} - {s.customerName ?? t.common.customerType[s.customerType]}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-gold-50 px-2 py-1 text-sm font-bold text-gold-700">
                      {formatCurrency(s.totalAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
