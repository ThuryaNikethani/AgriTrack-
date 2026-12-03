"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { parseForm, zDate, zOptionalDate, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { scheduleNextHarvest } from "@/lib/harvest-schedule";
import { MAX_PHOTOS_PER_HARVEST, addHarvestPhotos, photoFiles, removeCloudPhotos, type PhotoError } from "@/lib/harvest-photos";
import { getT } from "@/i18n/server";

/** Message for a photo that could not be saved. */
async function photoErrorState(error: PhotoError): Promise<ActionState> {
  const m = (await getT()).harvests.photos.errors;
  const message = error === "count" ? m.count(MAX_PHOTOS_PER_HARVEST) : m[error];
  return { ok: false, message, errors: { photos: [message] } };
}

function revalidateHarvestPages(cropId: string) {
  revalidatePath("/harvests");
  revalidatePath("/crops");
  revalidatePath(`/crops/${cropId}`);
  revalidatePath("/dashboard");
}

const scheduleSchema = z
  .object({
    cropId: z.string({ required_error: "Select a crop" }).min(1),
    scheduledDate: zDate,
    expectedQuantityKg: zPositive,
    actualDate: zOptionalDate,
    actualQuantityKg: z.coerce.number().min(0).optional(),
    notes: zOptionalText,
  })
  .refine((d) => (d.actualDate == null) === (d.actualQuantityKg == null), {
    message: "Enter both the harvest date and quantity, or leave both empty",
    path: ["actualQuantityKg"],
  });

export async function createHarvest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(scheduleSchema, formData);
  if (!parsed.success) return parsed.state;

  const harvest = await prisma.harvest.create({ data: parsed.data });
  const photoError = await addHarvestPhotos(harvest.id, photoFiles(formData));
  if (photoError) {
    await prisma.harvest.delete({ where: { id: harvest.id } });
    return photoErrorState(photoError);
  }
  if (parsed.data.actualDate) {
    await markCropHarvesting(parsed.data.cropId);
    await scheduleNextHarvest(parsed.data.cropId);
  }

  revalidateHarvestPages(parsed.data.cropId);
  redirect("/harvests");
}

const recordSchema = z.object({
  id: z.string().min(1),
  actualDate: zDate,
  actualQuantityKg: z.coerce.number({ invalid_type_error: "Enter a number" }).min(0, "Cannot be negative"),
  notes: zOptionalText,
});

export async function recordHarvest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(recordSchema, formData);
  if (!parsed.success) return parsed.state;

  const { id, ...data } = parsed.data;
  // Photos are checked first, so nothing is changed if one cannot be saved.
  const photoError = await addHarvestPhotos(id, photoFiles(formData));
  if (photoError) return photoErrorState(photoError);
  const harvest = await prisma.harvest.update({ where: { id }, data });
  await markCropHarvesting(harvest.cropId);
  await scheduleNextHarvest(harvest.cropId); // repeated crops: plan the next cut

  revalidateHarvestPages(harvest.cropId);
  redirect("/harvests");
}

export async function deleteHarvest(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  await removeCloudPhotos({ harvestId: id });
  const harvest = await prisma.harvest.delete({ where: { id } });
  revalidateHarvestPages(harvest.cropId);
}

/** A crop moves from GROWING to HARVESTING once its first harvest is recorded. */
async function markCropHarvesting(cropId: string) {
  await prisma.crop.updateMany({
    where: { id: cropId, status: "GROWING" },
    data: { status: "HARVESTING" },
  });
}

export async function deleteHarvestPhoto(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  await removeCloudPhotos({ id });
  const photo = await prisma.harvestPhoto.delete({ where: { id }, select: { harvestId: true, harvest: { select: { cropId: true } } } });
  revalidatePath(`/harvests/${photo.harvestId}/record`);
  revalidateHarvestPages(photo.harvest.cropId);
}
