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
import { enumLabel, formatCurrency, formatDate, formatKg } from "@/lib/utils";
import { deleteBatch } from "../actions";

export const metadata = { title: "Batch" };

function NextHarvest({ crop }: { crop: BatchCropRow }) {
  if (crop.status === "COMPLETED" || crop.status === "FAILED") {
    return <span className="text-gray-500">Ended {formatDate(crop.lastHarvest ?? crop.seasonEndDate)}</span>;
  }
  if (!crop.nextHarvest) return <span className="text-gray-400">-</span>;
  const days = differenceInCalendarDays(crop.nextHarvest, new Date());
  return (
    <span className={days < 0 ? "font-semibold text-red-600" : "text-gray-800"}>
      {formatDate(crop.nextHarvest)}
      <span className="block text-xs">
        {days < 0 ? `${-days}d overdue` : days === 0 ? "Today" : `in ${days}d`}
      </span>
    </span>
  );
}

function Harvested({ crop }: { crop: BatchCropRow }) {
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

function Money({ value }: { value: number }) {
  return <span className={value < 0 ? "text-red-600" : "text-gray-900"}>{formatCurrency(value)}</span>;
}

export default async function BatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [batch] = await getBatchSummaries(id);
  if (!batch) notFound();
  const t = batch.totals;

  return (
    <>
      <PageHeader
        title={batch.name}
        eyebrow={`${formatDate(batch.startDate)} – ${batch.endDate ? formatDate(batch.endDate) : "ongoing"}`}
        description={batch.notes ?? `${t.crops} crops · ${t.plants} plants`}
        actions={
          <>
            <Badge variant={batch.active ? "success" : "default"} className="bg-white">
              {batch.active ? "Active" : "Finished"}
            </Badge>
            <Link href={`/crops/new?batchId=${batch.id}`} className={buttonVariants({ variant: "gold" })}>
              <Plus /> Add crop to batch
            </Link>
            <Link href={`/batches/${batch.id}/edit`} className={buttonVariants({ variant: "outline" })}>
              <Pencil /> Edit
            </Link>
            <span className="rounded-lg bg-white">
              <DeleteButton
                action={deleteBatch}
                id={batch.id}
                confirmText="Delete this batch? Its crops and their records are kept, they just won't belong to a batch."
              />
            </span>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Crops"
          value={t.crops}
          hint={`${batch.repeated.length} repeated · ${batch.single.length} single`}
          icon={Layers}
        />
        <StatCard
          label="Harvested"
          value={formatKg(t.harvestedKg)}
          hint={`of ${formatKg(t.expectedKg)} expected`}
          icon={Scale}
          tone="sky"
        />
        <StatCard label="Revenue" value={formatCurrency(t.revenue)} hint={`Costs ${formatCurrency(t.totalCost)}`} icon={TrendingUp} tone="gold" />
        <StatCard
          label={t.profit >= 0 ? "Net profit" : "Net loss"}
          value={formatCurrency(t.profit)}
          icon={Wallet}
          tone={t.profit >= 0 ? "green" : "red"}
        />
      </div>

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Repeat className="h-5 w-5 text-green-700" />
              Repeated harvest crops
              <span className="text-sm font-normal text-gray-500">picked or cut again and again in this batch</span>
            </CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>Crop</TH>
                <TH>Every</TH>
                <TH>Harvests</TH>
                <TH>Next harvest</TH>
                <TH>Harvested</TH>
                <TH className="text-right">Revenue</TH>
                <TH className="text-right">Profit</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {batch.repeated.length === 0 && <EmptyRow colSpan={8} message="No repeated-harvest crops in this batch." />}
              {batch.repeated.map((c) => (
                <TR key={c.id}>
                  <TD>
                    <CropCell id={c.id} name={c.name} sub={[c.variety, c.bedLocation].filter(Boolean).join(" · ") || null} />
                  </TD>
                  <TD>{c.harvestIntervalDays} days</TD>
                  <TD>
                    <strong>{c.harvestsDone}</strong> <span className="text-gray-500">of ~{c.harvestsPlanned}</span>
                    <span className="block text-xs text-gray-500">
                      {Math.max(c.harvestsPlanned - c.harvestsDone, 0)} left · until {formatDate(c.seasonEndDate)}
                    </span>
                  </TD>
                  <TD>
                    <NextHarvest crop={c} />
                  </TD>
                  <TD>
                    <Harvested crop={c} />
                  </TD>
                  <TD className="text-right">
                    <Money value={c.revenue} />
                  </TD>
                  <TD className="text-right">
                    <Money value={c.profit} />
                  </TD>
                  <TD>
                    <Badge variant={cropStatusVariant[c.status]}>{enumLabel(c.status)}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Single harvest crops</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>Crop</TH>
                <TH>Planted</TH>
                <TH>Harvest</TH>
                <TH>Harvested</TH>
                <TH className="text-right">Revenue</TH>
                <TH className="text-right">Profit</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {batch.single.length === 0 && <EmptyRow colSpan={7} message="No single-harvest crops in this batch." />}
              {batch.single.map((c) => (
                <TR key={c.id}>
                  <TD>
                    <CropCell id={c.id} name={c.name} sub={[c.variety, c.bedLocation].filter(Boolean).join(" · ") || null} />
                  </TD>
                  <TD>{formatDate(c.plantedDate)}</TD>
                  <TD>
                    {c.harvestsDone > 0 ? (
                      <span className="text-gray-800">Harvested {formatDate(c.lastHarvest)}</span>
                    ) : (
                      <NextHarvest crop={c} />
                    )}
                  </TD>
                  <TD>
                    <Harvested crop={c} />
                  </TD>
                  <TD className="text-right">
                    <Money value={c.revenue} />
                  </TD>
                  <TD className="text-right">
                    <Money value={c.profit} />
                  </TD>
                  <TD>
                    <Badge variant={cropStatusVariant[c.status]}>{enumLabel(c.status)}</Badge>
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
