import Link from "next/link";
import { notFound } from "next/navigation";
import { differenceInCalendarDays } from "date-fns";
import { Layers, Pencil, Plus, Repeat, Scale, TrendingUp, Wallet } from "lucide-react";
import { getBatchSummaries, type BatchCropRow } from "@/lib/batches";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { CropCell, ProgressBar } from "@/components/crop-avatar";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { DeleteButton } from "@/components/form-helpers";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { cropStatusVariant } from "@/lib/crops";
import { getT } from "@/i18n/server";
import { prisma } from "@/lib/prisma";
import type { Dictionary } from "@/i18n/dictionaries";
import { deleteBatch } from "../actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const batch = await prisma.batch.findUnique({ where: { id: (await params).id }, select: { name: true } });
  return { title: batch?.name ?? (await getT()).batches.title };
}

function NextHarvest({ crop, t }: { crop: BatchCropRow; t: Dictionary }) {
  if (crop.status === "COMPLETED" || crop.status === "FAILED") {
    return <span className="text-gray-500">{t.batches.detail.ended(t.fmt.date(crop.lastHarvest ?? crop.seasonEndDate))}</span>;
  }
  if (!crop.nextHarvest) return <span className="text-gray-400">-</span>;
  const days = differenceInCalendarDays(crop.nextHarvest, new Date());
  return (
    <span className={days < 0 ? "font-semibold text-red-600" : "text-gray-800"}>
      {t.fmt.date(crop.nextHarvest)}
      <span className="block text-xs">
        {days < 0 ? t.common.relative.daysOverdue(-days) : days === 0 ? t.common.relative.today : t.common.relative.inDays(days)}
      </span>
    </span>
  );
}

function Harvested({ crop, t }: { crop: BatchCropRow; t: Dictionary }) {
  const formatKg = t.fmt.kg;
  const pct = crop.expectedYieldKg > 0 ? (crop.harvestedKg / crop.expectedYieldKg) * 100 : 0;
  return (
    <div className="min-w-32">
      <p className="text-sm">
        <strong>{formatKg(crop.harvestedKg)}</strong> <span className="text-gray-500">/ {formatKg(crop.expectedYieldKg)}</span>
      </p>
      <ProgressBar className="mt-1" value={pct} />
    </div>
  );
}

function Money({ value, t }: { value: number; t: Dictionary }) {
  return <span className={value < 0 ? "text-red-600" : "text-gray-900"}>{t.fmt.currency(value)}</span>;
}

export default async function BatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [batch] = await getBatchSummaries(id);
  if (!batch) notFound();
  const tot = batch.totals;
  const t = await getT();
  const c = t.batches.detail;
  const { currency: formatCurrency, date: formatDate, kg: formatKg } = t.fmt;

  return (
    <>
      <PageHeader
        title={batch.name}
        eyebrow={t.batches.period(formatDate(batch.startDate), batch.endDate ? formatDate(batch.endDate) : null)}
        description={batch.notes ?? t.batches.cropsPlants(tot.crops, tot.plants)}
        actions={
          <>
            <Badge variant={batch.active ? "success" : "default"} className="bg-white">
              {batch.active ? t.batches.active : t.batches.finished}
            </Badge>
            <Link href={`/crops/new?batchId=${batch.id}`} className={buttonVariants({ variant: "gold" })}>
              <Plus /> {c.addCrop}
            </Link>
            <Link href={`/batches/${batch.id}/edit`} className={buttonVariants({ variant: "outline" })}>
              <Pencil /> {t.common.actions.edit}
            </Link>
            <span className="rounded-lg bg-white">
              <DeleteButton
                action={deleteBatch} pin="batch"
                id={batch.id}
                confirmText={c.deleteConfirm}
              />
            </span>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={c.crops}
          value={tot.crops}
          hint={c.cropsHint(batch.repeated.length, batch.single.length)}
          icon={Layers}
          href={`/crops?batch=${batch.id}`}
        />
        <StatCard
          label={c.harvested}
          value={formatKg(tot.harvestedKg)}
          hint={c.harvestedHint(formatKg(tot.expectedKg))}
          icon={Scale}
          tone="sky"
        />
        <StatCard label={c.revenue} value={formatCurrency(tot.revenue)} hint={c.costsHint(formatCurrency(tot.totalCost))} icon={TrendingUp} tone="gold" />
        <StatCard
          label={tot.profit >= 0 ? c.netProfit : c.netLoss}
          value={formatCurrency(tot.profit)}
          icon={Wallet}
          tone={tot.profit >= 0 ? "green" : "red"}
        />
      </div>

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Repeat className="h-5 w-5 text-green-700" />
              {c.repeatedTitle}
              <span className="text-sm font-normal text-gray-500">{c.repeatedSub}</span>
            </CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.cols.crop}</TH>
                <TH>{c.cols.every}</TH>
                <TH>{c.cols.harvests}</TH>
                <TH>{c.cols.nextHarvest}</TH>
                <TH>{c.cols.harvested}</TH>
                <TH className="text-right">{c.cols.revenue}</TH>
                <TH className="text-right">{c.cols.profit}</TH>
                <TH>{c.cols.status}</TH>
              </tr>
            </THead>
            <TBody>
              {batch.repeated.length === 0 && <EmptyRow colSpan={8} message={c.emptyRepeated} />}
              {batch.repeated.map((crop) => (
                <TR key={crop.id}>
                  <TD>
                    <CropCell id={crop.id} name={crop.name} sub={[crop.variety, crop.bedLocation].filter(Boolean).join(" · ") || null} />
                  </TD>
                  <TD>{c.everyDays(crop.harvestIntervalDays ?? 0)}</TD>
                  <TD>
                    <strong>{c.doneOf(crop.harvestsDone, crop.harvestsPlanned)}</strong>
                    <span className="block text-xs text-gray-500">
                      {c.leftUntil(Math.max(crop.harvestsPlanned - crop.harvestsDone, 0), formatDate(crop.seasonEndDate))}
                    </span>
                  </TD>
                  <TD>
                    <NextHarvest crop={crop} t={t} />
                  </TD>
                  <TD>
                    <Harvested crop={crop} t={t} />
                  </TD>
                  <TD className="text-right">
                    <Money value={crop.revenue} t={t} />
                  </TD>
                  <TD className="text-right">
                    <Money value={crop.profit} t={t} />
                  </TD>
                  <TD>
                    <Badge variant={cropStatusVariant[crop.status]}>{t.common.cropStatus[crop.status]}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{c.singleTitle}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.cols.crop}</TH>
                <TH>{c.cols.planted}</TH>
                <TH>{c.cols.harvest}</TH>
                <TH>{c.cols.harvested}</TH>
                <TH className="text-right">{c.cols.revenue}</TH>
                <TH className="text-right">{c.cols.profit}</TH>
                <TH>{c.cols.status}</TH>
              </tr>
            </THead>
            <TBody>
              {batch.single.length === 0 && <EmptyRow colSpan={7} message={c.emptySingle} />}
              {batch.single.map((crop) => (
                <TR key={crop.id}>
                  <TD>
                    <CropCell id={crop.id} name={crop.name} sub={[crop.variety, crop.bedLocation].filter(Boolean).join(" · ") || null} />
                  </TD>
                  <TD>{formatDate(crop.plantedDate)}</TD>
                  <TD>
                    {crop.harvestsDone > 0 ? (
                      <span className="text-gray-800">{c.harvestedOn(formatDate(crop.lastHarvest))}</span>
                    ) : (
                      <NextHarvest crop={crop} t={t} />
                    )}
                  </TD>
                  <TD>
                    <Harvested crop={crop} t={t} />
                  </TD>
                  <TD className="text-right">
                    <Money value={crop.revenue} t={t} />
                  </TD>
                  <TD className="text-right">
                    <Money value={crop.profit} t={t} />
                  </TD>
                  <TD>
                    <Badge variant={cropStatusVariant[crop.status]}>{t.common.cropStatus[crop.status]}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
