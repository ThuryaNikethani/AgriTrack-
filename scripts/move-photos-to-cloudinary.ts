/**
 * Moves harvest photos that are kept in the database to Cloudinary.
 * Run once after setting CLOUDINARY_URL:  npm run photos:to-cloudinary
 */
import { prisma } from "@/lib/prisma";
import { isCloudinaryConfigured, uploadPhoto } from "@/lib/cloudinary";

(async () => {
  if (!isCloudinaryConfigured()) throw new Error("Set CLOUDINARY_URL first.");
  const photos = await prisma.harvestPhoto.findMany({ where: { storageKey: null }, select: { id: true } });
  console.log(`${photos.length} photo(s) to move`);
  for (const { id } of photos) {
    const photo = await prisma.harvestPhoto.findUniqueOrThrow({ where: { id }, select: { data: true } });
    if (!photo.data) continue;
    const up = await uploadPhoto(Buffer.from(photo.data));
    await prisma.harvestPhoto.update({
      where: { id },
      data: { storageKey: up.publicId, size: up.bytes, data: null, thumb: null },
    });
    console.log(`moved ${id}`);
  }
  await prisma.$disconnect();
})();
