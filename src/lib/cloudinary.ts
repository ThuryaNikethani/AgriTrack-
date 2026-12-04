import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";

/**
 * Harvest photos on Cloudinary (free plan: 25 credits a month).
 * Set CLOUDINARY_URL=cloudinary://<api key>:<api secret>@<cloud name>.
 * Photos are uploaded as "authenticated" (private): they can only be opened
 * with a signed link, which the app gives to signed-in users.
 */
export function isCloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_URL);
}

let configured = false;
function client() {
  if (!configured) {
    cloudinary.config({ secure: true }); // reads CLOUDINARY_URL
    configured = true;
  }
  return cloudinary;
}

const FOLDER = "agritrack/harvests";

export async function uploadPhoto(jpeg: Buffer): Promise<{ publicId: string; width: number; height: number; bytes: number }> {
  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    client()
      .uploader.upload_stream({ folder: FOLDER, type: "authenticated", resource_type: "image", format: "jpg" }, (error, res) =>
        error || !res ? reject(error ?? new Error("Upload failed")) : resolve(res),
      )
      .end(jpeg);
  });
  return { publicId: result.public_id, width: result.width, height: result.height, bytes: result.bytes };
}

/** Signed link to a photo: full size (max 1600 px) or a 320 px square thumbnail. */
export function photoUrl(publicId: string, thumb: boolean): string {
  return client().url(publicId, {
    type: "authenticated",
    sign_url: true,
    secure: true,
    format: "jpg",
    transformation: thumb
      ? [{ width: 320, height: 320, crop: "fill", quality: "auto" }]
      : [{ width: 1600, height: 1600, crop: "limit", quality: "auto" }],
  });
}

// Database backups ------------------------------------------------------------
// Saved as private ("authenticated") raw files; only admins get a signed link.

const BACKUP_FOLDER = "agritrack/backups";

export type BackupFileInfo = { publicId: string; createdAt: string; bytes: number };

export async function uploadBackupFile(gz: Buffer, name: string): Promise<BackupFileInfo> {
  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    client()
      .uploader.upload_stream(
        { folder: BACKUP_FOLDER, public_id: `${name}.json.gz`, type: "authenticated", resource_type: "raw", overwrite: true },
        (error, res) => (error || !res ? reject(error ?? new Error("Upload failed")) : resolve(res)),
      )
      .end(gz);
  });
  return { publicId: result.public_id, createdAt: result.created_at, bytes: result.bytes };
}

/** Saved backups, newest first. */
export async function listBackupFiles(): Promise<BackupFileInfo[]> {
  if (!isCloudinaryConfigured()) return [];
  const res = await client().api.resources({
    resource_type: "raw",
    type: "authenticated",
    prefix: `${BACKUP_FOLDER}/`,
    max_results: 100,
  });
  return (res.resources as { public_id: string; created_at: string; bytes: number }[])
    .map((r) => ({ publicId: r.public_id, createdAt: r.created_at, bytes: r.bytes }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** A short-lived signed link to download one backup. */
export function backupDownloadUrl(publicId: string): string {
  return client().utils.private_download_url(publicId, "", {
    resource_type: "raw",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + 300,
    attachment: true,
  });
}

export function isBackupId(publicId: string) {
  return publicId.startsWith(`${BACKUP_FOLDER}/`) && !publicId.includes("..");
}

export async function deleteBackupFiles(publicIds: string[]) {
  if (publicIds.length === 0) return;
  await client().api.delete_resources(publicIds, { type: "authenticated", resource_type: "raw", invalidate: true });
}

/** Removes photos from Cloudinary (errors are logged, not thrown). */
export async function deleteCloudPhotos(publicIds: string[]) {
  if (publicIds.length === 0 || !isCloudinaryConfigured()) return;
  try {
    await client().api.delete_resources(publicIds, { type: "authenticated", resource_type: "image", invalidate: true });
  } catch (error) {
    console.error("Could not delete photos from Cloudinary", error);
  }
}
