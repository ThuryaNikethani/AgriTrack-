import Link from "next/link";
import { Plus, Sprout } from "lucide-react";
import { CropBanner, ProgressBar } from "@/components/crop-avatar";
import { cropName, cropOtherName } from "@/lib/vegetables";
import { differenceInCalendarDays } from "date-fns";
import type { CropStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { FilterTabs } from "@/components/filter-tabs";
import { getBatchOptions } from "@/lib/batches";
import { buttonVariants } from "@/components/ui/button";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getT()).crops.shortTitle };
}

const VIEWS = {
  current: { statuses: ["GROWING", "HARVESTING"] },
  growing: { statuses: ["GROWING"] },
  harvesting: { statuses: ["HARVESTING"] },
  past: { statuses: ["COMPLETED", "FAILED"] },
  all: { statuses: ["GROWING", "HARVESTING", "COMPLETED", "FAILED"] },
} as const satisfies Record<string, { statuses: CropStatus[] }>;
type View = keyof typeof VIEWS;

export default async function CropsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; batch?: string }>;
}) {
  const { view: requested, batch: batchParam } = await searchParams;
  const t = await getT();
  const c = t.crops;
  const { date: formatDate, kg: formatKg } = t.fmt;
  const batches = await getBatchOptions();
  const batch = batches.find((b) => b.id === batchParam);
  // A chosen batch shows all its crops (it may have finished already).
  const view: View = requested && requested in VIEWS ? (requested as View) : batch ? "all" : "current";
  const batchWhere = batch ? { batchId: batch.id } : {};

  /** Keeps the other filter when one changes. */
  const hrefFor = (v: View, b: string | undefined) => {
    const q = new URLSearchParams();
    if (v !== (b ? "all" : "current")) q.set("view", v);
    if (b) q.set("batch", b);
    return q.size ? `/crops?${q}` : "/crops";
  };

  const [crops, counts] = await Promise.all([
    prisma.crop.findMany({
      where: { status: { in: [...VIEWS[view].statuses] }, ...batchWhere },
      orderBy: [{ plantedDate: "desc" }, { name: "asc" }],
      include: {
        batch: { select: { name: true } },
        harvests: {
          select: {
            scheduledDate: true,
            actualDate: true,
            actualQuantityKg: true,
          },
        },
      },
    }),
    prisma.crop.groupBy({ by: ["status"], where: batchWhere, _count: true }),
  ]);
  const countOf = (v: View) =>
    counts.filter((c) => (VIEWS[v].statuses as readonly string[]).includes(c.status)).reduce((n, c) => n + c._count, 0);

  // Past seasons (and "All") are grouped by batch, or by planting month for crops without one.
  const grouped = (view === "past" || view === "all") && !batch;
  const groups = new Map<string, typeof crops>();
  for (const crop of crops) {
    const key = grouped ? (crop.batch?.name ?? c.plantedIn(t.fmt.monthYear(crop.plantedDate))) : "";
    groups.set(key, [...(groups.get(key) ?? []), crop]);
  }

  return (
    <>
      <PageHeader
        title={c.title}
        description={c.description}
        actions={
          <Link href="/crops/new" className={buttonVariants({ variant: "gold" })}>
            <Plus /> {c.addCrop}
          </Link>
        }
      />

      <FilterTabs
        className="mb-6"
        tabs={(Object.keys(VIEWS) as View[]).map((v) => ({
          href: hrefFor(v, batch?.id),
          label: c.views[v],
          active: view === v,
          count: countOf(v),
        }))}
      />

      {batches.length > 0 && (
        <FilterTabs
          className="mb-6 ml-0 sm:ml-3"
          tabs={[
            { href: hrefFor(view, undefined), label: c.allBatches, active: !batch },
            ...batches.map((b) => ({ href: hrefFor("all", b.id), label: b.label, active: batch?.id === b.id })),
          ]}
        />
      )}

      {crops.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white/70 p-12 text-center text-gray-500">
          <Sprout className="h-8 w-8 text-green-500" />
          <p>{view === "past" ? c.emptyPast : c.empty}</p>
          <Link href="/crops/new" className={buttonVariants()}>
            <Plus /> {c.addFirst}
          </Link>
        </div>
      )}

      {[...groups].map(([title, list]) => (
        <section key={title} className="mb-8">
          {title && (
            <h2 className="mb-3 flex items-center gap-3 text-sm font-bold uppercase tracking-wider text-green-800">
              {title}
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">{list.length}</span>
              <span className="h-px flex-1 bg-green-100" />
            </h2>
          )}
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((crop) => {
              const harvested = crop.harvests.reduce((sum, h) => sum + (h.actualQuantityKg ?? 0), 0);
              const pct = crop.expectedYieldKg > 0 ? (harvested / crop.expectedYieldKg) * 100 : 0;
              const active = crop.status === "GROWING" || crop.status === "HARVESTING";
              const next = crop.harvests
                .filter((h) => h.actualDate == null)
                .sort((a, b) => a.scheduledDate.getTime() - b.scheduledDate.getTime())[0];
              const daysLeft = next ? differenceInCalendarDays(next.scheduledDate, new Date()) : null;
              const lastCut = Math.max(0, ...crop.harvests.map((h) => h.actualDate?.getTime() ?? 0));
              const ended = lastCut ? new Date(lastCut) : (crop.seasonEndDate ?? crop.expectedHarvestDate);
              const age = differenceInCalendarDays(new Date(), crop.plantedDate);
              return (
                <Link
                  key={crop.id}
                  href={`/crops/${crop.id}`}
                  className="group relative flex animate-fade-up flex-col overflow-hidden rounded-2xl border border-gray-200/70 bg-white/95 shadow-soft transition duration-200 hover:-translate-y-1 hover:border-green-300 hover:shadow-lift"
                >
                  <CropBanner name={crop.name} status={crop.status} />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="relative flex items-start gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-lg font-bold text-gray-900 group-hover:text-green-700">
                          {cropName(crop.name, t.locale)}
                        </p>
                        {crop.scientificName && (
                          <p className="truncate text-sm italic text-green-700">{crop.scientificName}</p>
                        )}
                        <p className="truncate text-sm text-gray-500">
                          {[
                            cropOtherName(crop.name, t.locale),
                            crop.variety,
                            crop.bedLocation,
                            crop.harvestIntervalDays ? c.card.every(crop.harvestIntervalDays) : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || c.card.polytunnel}
                        </p>
                      </div>
                    </div>

                    <div className="relative mt-5">
                      <div className="mb-1.5 flex items-baseline justify-between text-sm">
                        <span className="font-semibold text-gray-700">{c.card.harvested}</span>
                        <span className="text-gray-500">
                          <strong className="text-gray-900">{formatKg(harvested)}</strong> /{" "}
                          {formatKg(crop.expectedYieldKg)}
                        </span>
                      </div>
                      <ProgressBar value={pct} />
                    </div>

                    <dl className="relative mt-5 grid grid-cols-3 gap-2 border-t border-gray-100 pt-4 text-center">
                      <div>
                        <dt className="text-xs text-gray-500">{c.card.planted}</dt>
                        <dd className="text-sm font-semibold text-gray-800">{formatDate(crop.plantedDate)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500">{active ? c.card.nextHarvest : c.card.ended}</dt>
                        <dd
                          className={
                            active && daysLeft != null && daysLeft < 0
                              ? "text-sm font-semibold text-red-600"
                              : "text-sm font-semibold text-gray-800"
                          }
                        >
                          {!active
                            ? formatDate(ended)
                            : daysLeft == null
                              ? "-"
                              : daysLeft < 0
                                ? t.common.relative.daysOverdue(-daysLeft)
                                : daysLeft === 0
                                  ? t.common.relative.today
                                  : t.common.relative.inDays(daysLeft)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500">{c.card.plantsAge}</dt>
                        <dd className="text-sm font-semibold text-gray-800">
                          {crop.plantedQuantity} · {c.card.ageDays(age)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
