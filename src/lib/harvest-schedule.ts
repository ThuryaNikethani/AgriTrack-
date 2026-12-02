import { prisma } from "@/lib/prisma";
import { addDays } from "@/lib/utils";
import { expectedKgPerHarvest } from "@/lib/harvest";

/**
 * For crops that are harvested again and again (e.g. spring onion cut every
 * 3 weeks), schedules the next harvest after one is recorded.
 *
 * Nothing is scheduled when the crop is harvested once, the cycle is completed
 * or failed, a harvest is already waiting, or the next date is after the
 * season end date.
 */
export async function scheduleNextHarvest(cropId: string) {
  const crop = await prisma.crop.findUnique({
    where: { id: cropId },
    include: { harvests: { select: { scheduledDate: true, actualDate: true } } },
  });
  if (!crop?.harvestIntervalDays) return null;
  if (crop.status === "COMPLETED" || crop.status === "FAILED") return null;
  if (crop.harvests.some((h) => h.actualDate == null)) return null;

  const done = crop.harvests.map((h) => h.actualDate!.getTime());
  if (done.length === 0) return null;
  const next = addDays(new Date(Math.max(...done)), crop.harvestIntervalDays);
  if (crop.seasonEndDate && next > crop.seasonEndDate) return null;

  return prisma.harvest.create({
    data: { cropId, scheduledDate: next, expectedQuantityKg: expectedKgPerHarvest(crop) },
  });
}

/** Removes harvests that were planned but never recorded (used when a cycle ends). */
export async function clearPendingHarvests(cropId: string) {
  await prisma.harvest.deleteMany({ where: { cropId, actualDate: null } });
}
