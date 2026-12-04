import Link from "next/link";
import { notFound } from "next/navigation";
import { HandCoins, Pencil, Plus, RotateCcw, TrendingUp, Wallet } from "lucide-react";
import { CropAvatar, ProgressBar } from "@/components/crop-avatar";
import { StatCard } from "@/components/stat-card";
import { HarvestQuantityBadge, HarvestTimingBadge } from "@/components/harvest-badges";
import { HarvestPhotoBadge } from "@/components/harvest-photos";
import { harvestRowClass, isCompleted, plannedHarvestCount } from "@/lib/harvest";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { DeleteButton } from "@/components/form-helpers";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { cropStatusVariant } from "@/lib/crops";
import { cropName } from "@/lib/vegetables";
import { getT } from "@/i18n/server";
import { getCropProfitability } from "@/lib/finance";
import { deleteCrop } from "../actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const crop = await prisma.crop.findUnique({ where: { id: (await params).id }, select: { name: true } });
  return { title: crop ? cropName(crop.name, t.locale) : t.crops.shortTitle };
}

export default async function CropDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const c = t.crops.detail;
  const { currency: formatCurrency, date: formatDate, kg: formatKg, number: formatNumber } = t.fmt;
  const crop = await prisma.crop.findUnique({
    where: { id },
    include: {
      batch: { select: { id: true, name: true } },
      harvests: {
        orderBy: { scheduledDate: "asc" },
        include: { photos: { select: { id: true }, orderBy: { createdAt: "asc" } } },
      },
      fertilizerUsages: { orderBy: { date: "desc" }, include: { fertilizer: true } },
    },
  });
  if (!crop) notFound();
  const [[profit], paid] = await Promise.all([
    getCropProfitability(undefined, crop.id),
    prisma.payment.aggregate({ where: { sale: { cropId: crop.id } }, _sum: { amount: true } }),
  ]);
  // Of the sales income, how much the customers have paid so far.
  const received = Math.round(toNumber(paid._sum.amount) * 100) / 100;
  const toReceive = Math.max(0, Math.round(((profit?.revenue ?? 0) - received) * 100) / 100);

  const harvested = crop.harvests.reduce((sum, h) => sum + (h.actualQuantityKg ?? 0), 0);
  const harvestsDone = crop.harvests.filter((h) => h.actualDate != null).length;

  const details: [string, React.ReactNode][] = [
    [
      c.batch,
      crop.batch ? (
        <Link href={`/batches/${crop.batch.id}`} className="text-green-700 hover:underline">
          {crop.batch.name}
        </Link>
      ) : (
        "-"
      ),
    ],
    [c.scientificName, crop.scientificName ? <em>{crop.scientificName}</em> : "-"],
    [c.variety, crop.variety ?? "-"],
    [c.bed, crop.bedLocation ?? "-"],
    [c.planted, formatDate(crop.plantedDate)],
    [c.expectedHarvest, formatDate(crop.expectedHarvestDate)],
    [c.plants, crop.plantedQuantity],
    [c.harvesting, crop.harvestIntervalDays ? t.crops.plan.repeated(crop.harvestIntervalDays) : t.crops.plan.single],
    ...(crop.seasonEndDate
      ? ([
          [c.seasonEnds, formatDate(crop.seasonEndDate)],
          [c.harvests, c.harvestsDone(harvestsDone, plannedHarvestCount(crop))],
        ] as [string, React.ReactNode][])
      : []),
    [c.expectedYield, formatKg(crop.expectedYieldKg)],
    [c.harvestedSoFar, formatKg(harvested)],
    [c.sold, formatKg(profit?.soldKg ?? 0)],
  ];

  const financials: [string, number][] = profit
    ? [
        [c.revenueVilla, profit.villaRevenue],
        [c.revenueOther, profit.externalRevenue],
        [c.directExpenses, -profit.directExpenses],
        [c.fertilizerCost, -profit.fertilizerCost],
      ]
    : [];

  return (
    <>
      <PageHeader
        title={cropName(crop.name, t.locale)}
        eyebrow={[crop.scientificName, crop.variety, crop.bedLocation].filter(Boolean).join(" · ") || c.cropCycle}
        description={crop.notes ?? c.plantedSummary(formatDate(crop.plantedDate), crop.plantedQuantity)}
        actions={
          <>
            <Badge variant={cropStatusVariant[crop.status]} className="bg-white">
              {t.common.cropStatus[crop.status]}
            </Badge>
            <Link href={`/crops/new?from=${crop.id}`} className={buttonVariants({ variant: "gold" })}>
              <RotateCcw /> {c.startNewSeason}
            </Link>
            <Link href={`/crops/${crop.id}/edit`} className={buttonVariants({ variant: "outline" })}>
              <Pencil /> {t.common.actions.edit}
            </Link>
            <span className="rounded-lg bg-white">
              <DeleteButton
                action={deleteCrop} pin="crop"
                id={crop.id}
                confirmText={c.deleteConfirm}
              />
            </span>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="animate-fade-up rounded-2xl border border-gray-200/70 bg-white/95 p-5 shadow-soft">
          <div className="flex items-center gap-3">
            <CropAvatar name={crop.name} />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">{c.yieldProgress}</p>
              <p className="text-xl font-extrabold text-gray-900">
                {crop.expectedYieldKg > 0 ? Math.round((harvested / crop.expectedYieldKg) * 100) : 0}%
              </p>
            </div>
          </div>
          <ProgressBar className="mt-4" value={crop.expectedYieldKg > 0 ? (harvested / crop.expectedYieldKg) * 100 : 0} />
          <p className="mt-2 text-xs text-gray-500">
            {c.ofExpected(formatKg(harvested), formatKg(crop.expectedYieldKg))}
          </p>
        </div>
        <StatCard label={c.sold} value={formatKg(profit?.soldKg ?? 0)} icon={HandCoins} tone="sky" href={`/sales?cropId=${crop.id}#sales-list`} />
        <StatCard label={c.revenue} value={formatCurrency(profit?.revenue ?? 0)} icon={TrendingUp} tone="gold" href={`/sales?cropId=${crop.id}#sales-list`} />
        <StatCard
          label={(profit?.profit ?? 0) >= 0 ? c.netProfit : c.netLoss}
          value={formatCurrency(profit?.profit ?? 0)}
          icon={Wallet}
          tone={(profit?.profit ?? 0) >= 0 ? "green" : "red"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              {c.detailsTitle}
              <Badge variant={cropStatusVariant[crop.status]}>{t.common.cropStatus[crop.status]}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-gray-100 text-sm">
              {details.map(([label, value]) => (
                <div key={label} className="flex justify-between py-2">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="font-medium text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              {c.scheduleTitle}
              <Link href={`/harvests/new?cropId=${crop.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                <Plus /> {c.schedule}
              </Link>
            </CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.scheduled}</TH>
                <TH>{c.expected}</TH>
                <TH>{c.harvestedOn}</TH>
                <TH>{c.actual}</TH>
                <TH>{c.timing}</TH>
                <TH>{c.quantity}</TH>
                <TH>{t.harvests.photos.label}</TH>
                <TH />
              </tr>
            </THead>
            <TBody>
              {crop.harvests.length === 0 && <EmptyRow colSpan={8} />}
              {crop.harvests.map((h) => (
                <TR key={h.id} className={harvestRowClass(h)}>
                  <TD>{formatDate(h.scheduledDate)}</TD>
                  <TD>{formatKg(h.expectedQuantityKg)}</TD>
                  <TD>{formatDate(h.actualDate)}</TD>
                  <TD>{h.actualQuantityKg != null ? formatKg(h.actualQuantityKg) : "-"}</TD>
                  <TD>
                    <HarvestTimingBadge harvest={h} />
                  </TD>
                  <TD>
                    <HarvestQuantityBadge harvest={h} />
                  </TD>
                  <TD>
                    <HarvestPhotoBadge harvestId={h.id} photos={h.photos} />
                  </TD>
                  <TD>
                    <Link href={`/harvests/${h.id}/record`} className="text-xs text-green-700 hover:underline">
                      {isCompleted(h) ? t.common.actions.edit : t.common.actions.record}
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{c.profitTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-gray-100 text-sm">
              {financials.map(([label, value]) => (
                <div key={label} className="flex justify-between py-2">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className={value < 0 ? "text-red-600" : "text-gray-900"}>{formatCurrency(value)}</dd>
                </div>
              ))}
              <div className="flex justify-between py-2 font-semibold">
                <dt>{(profit?.profit ?? 0) >= 0 ? c.netProfit : c.netLoss}</dt>
                <dd className={(profit?.profit ?? 0) < 0 ? "text-red-600" : "text-green-700"}>
                  {formatCurrency(profit?.profit ?? 0)}
                </dd>
              </div>
            </dl>
            <dl className="mt-3 divide-y divide-gray-100 rounded-xl bg-gray-50 px-3 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-gray-500">{c.received}</dt>
                <dd className="font-medium text-green-700">{formatCurrency(received)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-gray-500">{c.toReceive}</dt>
                <dd className={toReceive > 0 ? "font-medium text-red-600" : "text-gray-900"}>{formatCurrency(toReceive)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{c.fertilizerTitle}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{t.common.words.date}</TH>
                <TH>{c.fertilizer}</TH>
                <TH className="text-right">{t.common.words.quantity}</TH>
                <TH>{t.common.words.notes}</TH>
              </tr>
            </THead>
            <TBody>
              {crop.fertilizerUsages.length === 0 && <EmptyRow colSpan={4} />}
              {crop.fertilizerUsages.map((u) => (
                <TR key={u.id}>
                  <TD>{formatDate(u.date)}</TD>
                  <TD>
                    <Link href={`/fertilizers/${u.fertilizer.id}`} className="text-green-700 hover:underline">
                      {u.fertilizer.name}
                    </Link>
                  </TD>
                  <TD className="text-right">
                    {formatNumber(u.quantity)} {u.fertilizer.unit}
                  </TD>
                  <TD>{u.notes ?? "-"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
