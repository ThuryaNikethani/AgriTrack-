"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { parseForm, zDate, zOptionalDate, zOptionalText, zPositive } from "@/lib/forms";
import { expectedKgPerHarvest } from "@/lib/harvest";
import { clearPendingHarvests, scheduleNextHarvest } from "@/lib/harvest-schedule";
import type { ActionState } from "@/components/form-helpers";

const cropSchema = z
  .object({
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
  .transform(({ harvestMode, harvestIntervalDays, seasonEndDate, ...rest }) => ({
    ...rest,
    harvestIntervalDays: harvestMode === "REPEATED" ? harvestIntervalDays! : null,
    seasonEndDate: harvestMode === "REPEATED" ? seasonEndDate! : null,
  }));

export async function createCrop(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = parseForm(cropSchema, formData);
  if (!parsed.success) return parsed.state;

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
  redirect(`/crops/${crop.id}`);
}

export async function updateCrop(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const parsed = parseForm(cropSchema, formData);
  if (!parsed.success) return parsed.state;

  await prisma.crop.update({ where: { id }, data: parsed.data });
  if (parsed.data.status === "COMPLETED" || parsed.data.status === "FAILED") {
    await clearPendingHarvests(id); // the cycle is over - no more harvests to wait for
  } else {
    await scheduleNextHarvest(id); // e.g. switched to repeated harvests after the last cut
  }

  revalidatePath("/crops");
  revalidatePath("/harvests");
  revalidatePath(`/crops/${id}`);
  redirect(`/crops/${id}`);
}

export async function deleteCrop(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const salesCount = await prisma.sale.count({ where: { cropId: id } });
  if (salesCount > 0) {
    // Sales are financial records - keep them. Mark the crop as completed instead.
    await prisma.crop.update({ where: { id }, data: { status: "COMPLETED" } });
  } else {
    await prisma.crop.delete({ where: { id } });
  }
  revalidatePath("/crops");
  redirect("/crops");
}
