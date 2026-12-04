"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { mayChange, pinDeniedState } from "@/lib/change-pin";
import { parseForm, zDate, zOptionalDate, zOptionalText, zPositive } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";
import { scheduleNextHarvest } from "@/lib/harvest-schedule";
import { MAX_PHOTOS_PER_HARVEST, addHarvestPhotos, photoFiles, removeCloudPhotos, type PhotoError } from "@/lib/harvest-photos";
import { getT } from "@/i18n/server";
import { audit, cropLabel, dayLabel } from "@/lib/audit";

const harvestLabel = (h: { scheduledDate: Date; actualDate?: Date | null; crop: { name: string; bedLocation: string | null } }) =>
  `${cropLabel(h.crop)} · ${dayLabel(h.actualDate ?? h.scheduledDate)}`;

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

  const harvest = await prisma.harvest.create({ data: parsed.data, include: { crop: true } });
  const newPhotos = photoFiles(formData);
  const photoError = await addHarvestPhotos(harvest.id, newPhotos);
  if (photoError) {
    await prisma.harvest.delete({ where: { id: harvest.id } });
    return photoErrorState(photoError);
  }
  const { crop: _crop, ...created } = harvest;
  await audit({ action: "CREATE", entity: "harvest", entityId: harvest.id, label: harvestLabel(harvest), after: { ...created, photos: newPhotos.length } });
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
  const user = await requireUser();
  const parsed = await parseForm(recordSchema, formData);
  if (!parsed.success) return parsed.state;

  const { id, ...data } = parsed.data;
  const current = await prisma.harvest.findUnique({ where: { id }, select: { actualQuantityKg: true } });
  // Recording a planned harvest is new data; changing a recorded one is an edit.
  if (current?.actualQuantityKg != null && !(await mayChange("harvest", id, user.id, formData))) return pinDeniedState();
  const soldError = await soldQuantityError(id, data.actualQuantityKg);
  if (soldError) return soldError;
  // Photos are checked first, so nothing is changed if one cannot be saved.
  const newPhotos = photoFiles(formData);
  const photoError = await addHarvestPhotos(id, newPhotos);
  if (photoError) return photoErrorState(photoError);
  const before = await prisma.harvest.findUnique({ where: { id } });
  const { crop, ...harvest } = await prisma.harvest.update({ where: { id }, data, include: { crop: true } });
  await audit({ action: "UPDATE", entity: "harvest", entityId: id, label: harvestLabel({ ...harvest, crop }), before, after: harvest });
  if (newPhotos.length > 0) {
    await audit({ action: "CREATE", entity: "harvestPhoto", entityId: id, label: harvestLabel({ ...harvest, crop }), after: { photos: newPhotos.length } });
  }
  await markCropHarvesting(harvest.cropId);
  await scheduleNextHarvest(harvest.cropId); // repeated crops: plan the next cut

  revalidateHarvestPages(harvest.cropId);
  redirect("/harvests");
}

export async function deleteHarvest(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("harvest", id, user.id, formData))) return;
  await removeCloudPhotos({ harvestId: id });
  const { crop, ...harvest } = await prisma.harvest.delete({ where: { id }, include: { crop: true } });
  await audit({ action: "DELETE", entity: "harvest", entityId: id, label: harvestLabel({ ...harvest, crop }), before: harvest });
  revalidateHarvestPages(harvest.cropId);
}

/**
 * A harvest cannot be changed to less than what was already sold from it, and a
 * crop's harvests cannot add up to less than what was sold from the crop.
 */
async function soldQuantityError(harvestId: string, newKg: number): Promise<ActionState | null> {
  const saleFields = { id: true, saleDate: true, quantityKg: true, customer: { select: { name: true } } } as const;
  const harvest = await prisma.harvest.findUnique({
    where: { id: harvestId },
    select: { cropId: true, sales: { select: saleFields, orderBy: { saleDate: "desc" } } },
  });
  if (!harvest) return null;
  const t = await getT();
  const m = t.harvests.soldCheck;
  const kg = (n: number) => t.fmt.number(n, 3);
  // Links to the sales, so a wrongly entered one can be fixed first.
  const links = (sales: typeof harvest.sales) =>
    sales.slice(0, 5).map((s) => ({
      href: `/sales/${s.id}`,
      label: m.saleLink(t.fmt.date(s.saleDate), s.customer.name, kg(s.quantityKg)),
    }));
  const soldHere = harvest.sales.reduce((s, x) => s + x.quantityKg, 0);
  if (newKg + 1e-9 < soldHere) {
    return { ok: false, message: m.harvest(kg(soldHere)), errors: { actualQuantityKg: [m.field] }, links: links(harvest.sales) };
  }
  const [others, cropSales] = await Promise.all([
    prisma.harvest.aggregate({ where: { cropId: harvest.cropId, id: { not: harvestId } }, _sum: { actualQuantityKg: true } }),
    prisma.sale.findMany({ where: { cropId: harvest.cropId }, select: saleFields, orderBy: { saleDate: "desc" } }),
  ]);
  const cropSold = cropSales.reduce((s, x) => s + x.quantityKg, 0);
  if ((others._sum.actualQuantityKg ?? 0) + newKg + 1e-9 < cropSold) {
    return { ok: false, message: m.crop(kg(cropSold)), errors: { actualQuantityKg: [m.field] }, links: links(cropSales) };
  }
  return null;
}

/** A crop moves from GROWING to HARVESTING once its first harvest is recorded. */
async function markCropHarvesting(cropId: string) {
  await prisma.crop.updateMany({
    where: { id: cropId, status: "GROWING" },
    data: { status: "HARVESTING" },
  });
}

export async function deleteHarvestPhoto(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await mayChange("harvestPhoto", id, user.id, formData))) return;
  await removeCloudPhotos({ id });
  const photo = await prisma.harvestPhoto.delete({
    where: { id },
    select: { harvestId: true, contentType: true, size: true, harvest: { select: { cropId: true, scheduledDate: true, actualDate: true, crop: true } } },
  });
  await audit({
    action: "DELETE",
    entity: "harvestPhoto",
    entityId: id,
    label: harvestLabel(photo.harvest),
    before: { contentType: photo.contentType, size: photo.size },
  });
  revalidatePath(`/harvests/${photo.harvestId}/record`);
  revalidateHarvestPages(photo.harvest.cropId);
}
