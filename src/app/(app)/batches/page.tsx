import Link from "next/link";
import { Layers, Plus, Repeat } from "lucide-react";
import { getBatchSummaries } from "@/lib/batches";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { CropAvatar, ProgressBar } from "@/components/crop-avatar";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { formatCurrency, formatDate, formatKg } from "@/lib/utils";

export const metadata = { title: "Batches" };

export default async function BatchesPage() {
  const [batches, unassigned] = await Promise.all([
    getBatchSummaries(),
    prisma.crop.count({ where: { batchId: null } }),
  ]);

  return (
    <>
      <PageHeader
        title="Batches"
        description="Each batch is one round of planting. See what each batch grew, harvested and earned."
        actions={
          <Link href="/batches/new" className={buttonVariants({ variant: "gold" })}>
            <Plus /> New batch
          </Link>
        }
      />

      {batches.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white/70 p-12 text-center text-gray-500">
          <Layers className="h-8 w-8 text-green-500" />
          <p>No batches yet.</p>
          <Link href="/batches/new" className={buttonVariants()}>
            <Plus /> Create the first batch
          </Link>
        </div>
      )}

      {unassigned > 0 && (
        <p className="mb-5 rounded-xl border border-gold-300 bg-gold-50 px-4 py-3 text-sm text-gray-700">
          {unassigned} crop{unassigned === 1 ? " is" : "s are"} not in a batch. Edit the crop and choose its batch.
        </p>
      )}

      <div className="mb-8 grid gap-5 lg:grid-cols-2">
        {batches.map((b) => {
          const pct = b.totals.expectedKg > 0 ? (b.totals.harvestedKg / b.totals.expectedKg) * 100 : 0;
          return (
            <Link
              key={b.id}
              href={`/batches/${b.id}`}
              className="group animate-fade-up rounded-2xl border border-gray-200/70 bg-white/95 p-5 shadow-soft transition duration-200 hover:-translate-y-1 hover:border-green-300 hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold text-gray-900 group-hover:text-green-700">{b.name}</p>
                  <p className="text-sm text-gray-500">
                    {formatDate(b.startDate)} – {b.endDate ? formatDate(b.endDate) : "ongoing"} · {b.totals.crops} crops ·{" "}
                    {b.totals.plants} plants
                  </p>
                </div>
                <Badge variant={b.active ? "success" : "default"}>{b.active ? "Active" : "Finished"}</Badge>
              </div>

              <div className="mt-4 space-y-2">
                {[
                  { title: "Repeated harvests", crops: b.repeated, icon: true },
                  { title: "Single harvest", crops: b.single, icon: false },
                ]
                  .filter((g) => g.crops.length > 0)
                  .map((g) => (
                    <div key={g.title}>
                      <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-gray-500">
                        {g.icon && <Repeat className="h-3.5 w-3.5" />} {g.title}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {g.crops.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1.5 rounded-full bg-green-50 py-0.5 pl-0.5 pr-2.5 text-sm text-green-900 ring-1 ring-green-100"
                          >
                            <CropAvatar name={c.name} size="sm" />
                            {c.name}
                            {c.harvestIntervalDays != null && (
                              <span className="text-xs text-green-700">
                                {c.harvestsDone}/{c.harvestsPlanned}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>

              <div className="mt-4">
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold text-gray-700">Harvested</span>
                  <span className="text-gray-500">
                    <strong className="text-gray-900">{formatKg(b.totals.harvestedKg)}</strong> / {formatKg(b.totals.expectedKg)}
                  </span>
                </div>
                <ProgressBar value={pct} />
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-gray-100 pt-4 text-center">
                <div>
                  <dt className="text-xs text-gray-500">Revenue</dt>
                  <dd className="text-sm font-semibold text-gray-800">{formatCurrency(b.totals.revenue)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Costs</dt>
                  <dd className="text-sm font-semibold text-gray-800">{formatCurrency(b.totals.totalCost)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">{b.totals.profit >= 0 ? "Profit" : "Loss"}</dt>
                  <dd className={`text-sm font-semibold ${b.totals.profit < 0 ? "text-red-600" : "text-green-700"}`}>
                    {formatCurrency(b.totals.profit)}
                  </dd>
                </div>
              </dl>
            </Link>
          );
        })}
      </div>

      {batches.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Compare batches</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>Batch</TH>
                <TH>Period</TH>
                <TH className="text-right">Crops</TH>
                <TH className="text-right">Harvested</TH>
                <TH className="text-right">Revenue</TH>
                <TH className="text-right">Costs</TH>
                <TH className="text-right">Profit</TH>
              </tr>
            </THead>
            <TBody>
              {batches.map((b) => (
                <TR key={b.id}>
                  <TD>
                    <Link href={`/batches/${b.id}`} className="font-semibold text-green-700 hover:underline">
                      {b.name}
                    </Link>
                  </TD>
                  <TD>
                    {formatDate(b.startDate)} – {b.endDate ? formatDate(b.endDate) : "ongoing"}
                  </TD>
                  <TD className="text-right">{b.totals.crops}</TD>
                  <TD className="text-right">{formatKg(b.totals.harvestedKg)}</TD>
                  <TD className="text-right">{formatCurrency(b.totals.revenue)}</TD>
                  <TD className="text-right">{formatCurrency(b.totals.totalCost)}</TD>
                  <TD className={`text-right font-semibold ${b.totals.profit < 0 ? "text-red-600" : "text-green-700"}`}>
                    {formatCurrency(b.totals.profit)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </>
  );
}
