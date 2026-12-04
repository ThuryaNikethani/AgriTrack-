"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { mayChange, pinDeniedState } from "@/lib/change-pin";
import { parseForm, zDate, zOptionalDate, zOptionalText, zPositive } from "@/lib/forms";
import { expectedKgPerHarvest } from "@/lib/harvest";
import { clearPendingHarvests, scheduleNextHarvest } from "@/lib/harvest-schedule";
import { NEW_BATCH, suggestNewBatch } from "@/lib/batches";
import { findVegetable } from "@/lib/vegetables";
import { getLocale } from "@/i18n/server";
import { removeCloudPhotos } from "@/lib/harvest-photos";
import type { ActionState } from "@/components/form-helpers";
import { audit, cropLabel } from "@/lib/audit";

const cropSchema = z
  .object({
    batchId: z.string().optional(),
    name: z.string({ required_error: "Vegetable name is required" }).min(1).max(100),
    scientificName: z.string().max(150).optional(),
    variety: z.string().max(100).optional(),
    bedLocation: z.string().max(100).optional(),
    plantedDate: zDate,
    expectedHarvestDate: zDate,
    plantedQuantity: z.coerce.number().int("Whole number").positive("Must be greater than 0"),
    expectedYieldKg: zPositive,
    status: z.enum(["GROWING", "HARVESTING", "COMPLETED", "FAILED"]).default("GROWING"),
    harvestMode: z.enum(["SINGLE", "REPEATED"]).default("SINGLE"),
    harvestIntervalDays: z.coerce.number().int("Whole number").min(1, "At least 1 day").max(365).optional(),
    seasonEndDate: zOptionalDate,
    notes: zOptionalText,
  })
  .refine((d) => d.expectedHarvestDate >= d.plantedDate, {
    message: "Harvest date must be after the planting date",
    path: ["expectedHarvestDate"],
  })
  .refine((d) => d.harvestMode === "SINGLE" || d.harvestIntervalDays != null, {
    message: "Enter how often it is harvested",
    path: ["harvestIntervalDays"],
  })
  .refine((d) => d.harvestMode === "SINGLE" || d.seasonEndDate != null, {
    message: "Enter when the season ends",
    path: ["seasonEndDate"],
  })
  .refine((d) => d.harvestMode === "SINGLE" || !d.seasonEndDate || d.seasonEndDate >= d.expectedHarvestDate, {
    message: "Season end must be on or after the first harvest",
    path: ["seasonEndDate"],
  })
  .transform(({ harvestMode, harvestIntervalDays, seasonEndDate, batchId, ...rest }) => ({
    ...rest,
    // Catalogue vegetables typed in Sinhala or Singlish are saved under one (English) name.
    name: findVegetable(rest.name)?.name ?? rest.name,
    batchId: batchId ?? null,
    harvestIntervalDays: harvestMode === "REPEATED" ? harvestIntervalDays! : null,
    seasonEndDate: harvestMode === "REPEATED" ? seasonEndDate! : null,
  }));

/** "new" in the batch select creates the next batch, starting on the planting date. */
async function resolveBatch(data: { batchId: string | null; plantedDate: Date }) {
  if (data.batchId !== NEW_BATCH) return data.batchId;
  const batch = await prisma.batch.create({ data: await suggestNewBatch(data.plantedDate, await getLocale()) });
  await audit({ action: "CREATE", entity: "batch", entityId: batch.id, label: batch.name, after: batch });
  revalidatePath("/batches");
  return batch.id;
}

export async function createCrop(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(cropSchema, formData);
  if (!parsed.success) return parsed.state;
  parsed.data.batchId = await resolveBatch(parsed.data);

  const crop = await prisma.crop.create({
    data: {
      ...parsed.data,
      // First scheduled harvest uses the expected harvest date. For repeated
      // harvests the expected yield is shared across the season's harvests.
      harvests: {
        create: {
          scheduledDate: parsed.data.expectedHarvestDate,
          expectedQuantityKg: expectedKgPerHarvest(parsed.data),
        },
      },
    },
  });

  await audit({ action: "CREATE", entity: "crop", entityId: crop.id, label: cropLabel(crop), after: crop });

  // "Start new season": the earlier cycle in this bed ends.
  const previousCropId = String(formData.get("previousCropId") ?? "");
  if (previousCropId && formData.get("completePrevious") === "on") {
    await prisma.crop.updateMany({
      where: { id: previousCropId, status: { in: ["GROWING", "HARVESTING"] } },
      data: { status: "COMPLETED" },
    });
    await clearPendingHarvests(previousCropId);
    revalidatePath(`/crops/${previousCropId}`);
  }

  revalidatePath("/crops");
  revalidatePath("/harvests");
  revalidatePath("/batches", "layout");
  redirect(`/crops/${crop.id}`);
}

export async function updateCrop(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("crop", id, user.id, formData))) return pinDeniedState();
  const parsed = await parseForm(cropSchema, formData);
  if (!parsed.success) return parsed.state;
  parsed.data.batchId = await resolveBatch(parsed.data);

  const before = await prisma.crop.findUnique({ where: { id } });
  const crop = await prisma.crop.update({ where: { id }, data: parsed.data });
  await audit({ action: "UPDATE", entity: "crop", entityId: id, label: cropLabel(crop), before, after: crop });
  if (parsed.data.status === "COMPLETED" || parsed.data.status === "FAILED") {
    await clearPendingHarvests(id); // the cycle is over - no more harvests to wait for
  } else {
    await scheduleNextHarvest(id); // e.g. switched to repeated harvests after the last cut
  }

  revalidatePath("/crops");
  revalidatePath("/harvests");
  revalidatePath("/batches", "layout");
  revalidatePath(`/crops/${id}`);
  redirect(`/crops/${id}`);
}

export async function deleteCrop(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("crop", id, user.id, formData))) return;
  const salesCount = await prisma.sale.count({ where: { cropId: id } });
  if (salesCount > 0) {
    // Sales are financial records - keep them. Mark the crop as completed instead.
    const before = await prisma.crop.findUnique({ where: { id } });
    const crop = await prisma.crop.update({ where: { id }, data: { status: "COMPLETED" } });
    await audit({ action: "UPDATE", entity: "crop", entityId: id, label: cropLabel(crop), before, after: crop });
  } else {
    await removeCloudPhotos({ harvest: { cropId: id } });
    const crop = await prisma.crop.delete({ where: { id } });
    await audit({ action: "DELETE", entity: "crop", entityId: id, label: cropLabel(crop), before: crop });
  }
  revalidatePath("/crops");
  redirect("/crops");
}
