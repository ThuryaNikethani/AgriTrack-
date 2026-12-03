import sharp from "sharp";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteCloudPhotos, isCloudinaryConfigured, uploadPhoto } from "@/lib/cloudinary";

import { MAX_PHOTOS_PER_HARVEST } from "@/lib/harvest-photo-limits";

export { MAX_PHOTOS_PER_HARVEST };

/** Photos are made smaller in the browser first; this limit is a safety net. */
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

export type PhotoError = "type" | "size" | "count";

/** The uploaded image files from a form ("photos" field). Empty file inputs are ignored. */
export function photoFiles(formData: FormData): File[] {
  return formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
}

type Prepared = { data: Buffer; thumb: Buffer; width: number; height: number };

/**
 * Turns an upload into a JPEG of at most 1600 px plus a 320 px thumbnail.
 * Rotation from the camera is applied and hidden details (e.g. GPS location) are removed.
 * Returns null if the file is not a readable image.
 */
async function prepare(file: File): Promise<Prepared | null> {
  try {
    const input = Buffer.from(await file.arrayBuffer());
    const base = sharp(input, { failOn: "error" }).rotate();
    const { data, info } = await base
      .clone()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const thumb = await base.clone().resize({ width: 320, height: 320, fit: "cover" }).jpeg({ quality: 70 }).toBuffer();
    return { data, thumb, width: info.width, height: info.height };
  } catch {
    return null;
  }
}

/**
 * Photos are kept in the database until it reaches this size, then new photos go
 * to Cloudinary. The rest of the Neon free plan's 1 GB stays free for the other
 * records (crops, harvests, sales...), so the app never stops saving them.
 * Change with PHOTO_DB_LIMIT_MB.
 */
export const PHOTO_DB_LIMIT_MB = Number(process.env.PHOTO_DB_LIMIT_MB) || 700;

/** True if the database stays under the photo limit after adding `bytes`. */
async function databaseHasRoom(bytes: number): Promise<boolean> {
  try {
    const [row] = await prisma.$queryRaw<{ size: bigint }[]>`SELECT pg_database_size(current_database()) AS size`;
    return Number(row.size) + bytes < PHOTO_DB_LIMIT_MB * 1024 * 1024;
  } catch {
    return false; // size unknown: play safe and use Cloudinary
  }
}

/**
 * Checks and saves photos for a harvest. Nothing is saved if any file is not
 * allowed; the error code says why.
 */
export async function addHarvestPhotos(harvestId: string, files: File[]): Promise<PhotoError | null> {
  if (files.length === 0) return null;
  const existing = await prisma.harvestPhoto.count({ where: { harvestId } });
  if (existing + files.length > MAX_PHOTOS_PER_HARVEST) return "count";
  if (files.some((f) => f.size > MAX_PHOTO_BYTES)) return "size";
  if (files.some((f) => f.type && !IMAGE_TYPES.includes(f.type))) return "type";

  const prepared: Prepared[] = [];
  for (const file of files) {
    const p = await prepare(file);
    if (!p) return "type";
    prepared.push(p);
  }

  // The database first; Cloudinary once the database is getting full.
  const incoming = prepared.reduce((s, p) => s + p.data.length + p.thumb.length, 0);
  if (isCloudinaryConfigured() && !(await databaseHasRoom(incoming))) {
    for (const p of prepared) {
      const up = await uploadPhoto(p.data);
      await prisma.harvestPhoto.create({
        data: { harvestId, storageKey: up.publicId, contentType: "image/jpeg", size: up.bytes, width: up.width, height: up.height },
      });
    }
    return null;
  }
  await prisma.harvestPhoto.createMany({
    data: prepared.map((p) => ({
      harvestId,
      data: new Uint8Array(p.data),
      thumb: new Uint8Array(p.thumb),
      contentType: "image/jpeg",
      size: p.data.length,
      width: p.width,
      height: p.height,
    })),
  });
  return null;
}

/**
 * Removes the Cloudinary copies of photos that are about to be deleted
 * (one photo, a harvest's photos or a crop's photos).
 */
export async function removeCloudPhotos(where: Prisma.HarvestPhotoWhereInput) {
  const rows = await prisma.harvestPhoto.findMany({ where: { ...where, storageKey: { not: null } }, select: { storageKey: true } });
  await deleteCloudPhotos(rows.map((r) => r.storageKey!));
}
