import type { CropStatus } from "@prisma/client";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { getCropProfitability } from "@/lib/finance";
import { plannedHarvestCount } from "@/lib/harvest";
import { addDays } from "@/lib/utils";
import { DEFAULT_SEASON_DAYS } from "@/lib/vegetables";
import type { Locale } from "@/i18n/config";
import { dictionaries } from "@/i18n/dictionaries";

export type BatchCropRow = {
  id: string;
  name: string;
  variety: string | null;
  bedLocation: string | null;
  status: CropStatus;
  plantedDate: Date;
  plantedQuantity: number;
  harvestIntervalDays: number | null;
  seasonEndDate: Date | null;
  expectedHarvestDate: Date;
  harvestsDone: number;
  harvestsPlanned: number;
  nextHarvest: Date | null;
  lastHarvest: Date | null;
  harvestedKg: number;
  expectedYieldKg: number;
  revenue: number;
  totalCost: number;
  profit: number;
};

export type BatchTotals = {
  crops: number;
  plants: number;
  harvestedKg: number;
  expectedKg: number;
  revenue: number;
  totalCost: number;
  profit: number;
};

export type BatchSummary = {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date | null;
  notes: string | null;
  active: boolean;
  crops: BatchCropRow[];
  repeated: BatchCropRow[];
  single: BatchCropRow[];
  totals: BatchTotals;
};

const ACTIVE: CropStatus[] = ["GROWING", "HARVESTING"];

/**
 * Batches with their crops, harvest progress and profit, newest first.
 * Pass an id to load a single batch.
 */
export async function getBatchSummaries(batchId?: string): Promise<BatchSummary[]> {
  const [batches, profits] = await Promise.all([
    prisma.batch.findMany({
      where: batchId ? { id: batchId } : undefined,
      orderBy: { startDate: "desc" },
      include: {
        crops: {
          orderBy: [{ name: "asc" }],
          include: { harvests: { select: { scheduledDate: true, actualDate: true, actualQuantityKg: true } } },
        },
      },
    }),
    getCropProfitability(undefined, undefined, batchId),
  ]);
  const profitOf = new Map(profits.map((p) => [p.cropId, p]));

  return batches.map((b) => {
    const crops: BatchCropRow[] = b.crops.map((c) => {
      const done = c.harvests.filter((h) => h.actualDate != null);
      const pending = c.harvests
        .filter((h) => h.actualDate == null)
        .sort((x, y) => x.scheduledDate.getTime() - y.scheduledDate.getTime());
      const last = Math.max(0, ...done.map((h) => h.actualDate!.getTime()));
      const p = profitOf.get(c.id);
      return {
        id: c.id,
        name: c.name,
        variety: c.variety,
        bedLocation: c.bedLocation,
        status: c.status,
        plantedDate: c.plantedDate,
        plantedQuantity: c.plantedQuantity,
        harvestIntervalDays: c.harvestIntervalDays,
        seasonEndDate: c.seasonEndDate,
        expectedHarvestDate: c.expectedHarvestDate,
        harvestsDone: done.length,
        harvestsPlanned: Math.max(plannedHarvestCount(c), done.length),
        nextHarvest: pending[0]?.scheduledDate ?? null,
        lastHarvest: last ? new Date(last) : null,
        harvestedKg: done.reduce((s, h) => s + (h.actualQuantityKg ?? 0), 0),
        expectedYieldKg: c.expectedYieldKg,
        revenue: p?.revenue ?? 0,
        totalCost: p?.totalCost ?? 0,
        profit: p?.profit ?? 0,
      };
    });
    const sum = (f: (c: BatchCropRow) => number) => Math.round(crops.reduce((s, c) => s + f(c), 0) * 100) / 100;
    return {
      id: b.id,
      name: b.name,
      startDate: b.startDate,
      endDate: b.endDate,
      notes: b.notes,
      active: crops.length === 0 || crops.some((c) => ACTIVE.includes(c.status)),
      crops,
      repeated: crops.filter((c) => c.harvestIntervalDays != null),
      single: crops.filter((c) => c.harvestIntervalDays == null),
      totals: {
        crops: crops.length,
        plants: sum((c) => c.plantedQuantity),
        harvestedKg: sum((c) => c.harvestedKg),
        expectedKg: sum((c) => c.expectedYieldKg),
        revenue: sum((c) => c.revenue),
        totalCost: sum((c) => c.totalCost),
        profit: sum((c) => c.profit),
      },
    };
  });
}

/** Value of the "create a new batch" choice in the crop form. */
export const NEW_BATCH = "new";

/** Batches for select boxes, newest first. */
export function getBatchOptions() {
  return prisma.batch
    .findMany({ orderBy: { startDate: "desc" }, select: { id: true, name: true, startDate: true } })
    .then((rows) => rows.map((b) => ({ id: b.id, label: b.name, startDate: b.startDate })));
}

/** Suggested values for a new batch: "Batch 3 - Dec 2026", starting today, about 6 months long. */
export async function suggestNewBatch(start = new Date(), locale: Locale = "en") {
  const count = await prisma.batch.count();
  const t = dictionaries[locale];
  const month = locale === "si" ? t.fmt.monthYear(start) : format(start, "MMM yyyy");
  return {
    name: t.batches.suggestedName(count + 1, month),
    startDate: start,
    endDate: addDays(start, DEFAULT_SEASON_DAYS),
  };
}
