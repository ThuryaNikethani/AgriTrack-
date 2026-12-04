import Link from "next/link";
import { Camera } from "lucide-react";
import { DeleteButton } from "@/components/form-helpers";
import { deleteHarvestPhoto } from "@/app/(app)/harvests/actions";
import { getT } from "@/i18n/server";

const src = (id: string, thumb = false) => `/api/harvest-photos/${id}${thumb ? "?size=thumb" : ""}`;

/** Photos of a harvest: thumbnails that open the full photo, each with a delete button. */
export async function HarvestPhotoGallery({ photos }: { photos: { id: string }[] }) {
  const p = (await getT()).harvests.photos;
  if (photos.length === 0) return <p className="text-sm text-gray-500">{p.none}</p>;
  return (
    <div className="flex flex-wrap gap-3">
      {photos.map((photo) => (
        <div key={photo.id} className="relative">
          <a href={src(photo.id)} target="_blank" rel="noreferrer" className="block h-28 w-28 overflow-hidden rounded-xl ring-1 ring-gray-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(photo.id, true)} alt="" loading="lazy" className="h-full w-full object-cover transition hover:scale-105" />
          </a>
          <span className="absolute right-1 top-1 rounded-lg bg-white/90 shadow">
            <DeleteButton action={deleteHarvestPhoto} pin="harvestPhoto" id={photo.id} confirmText={p.deleteConfirm} />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Small thumbnail + photo count for tables, linking to the harvest. */
export async function HarvestPhotoBadge({ harvestId, photos }: { harvestId: string; photos: { id: string }[] }) {
  if (photos.length === 0) return <span className="text-gray-300">-</span>;
  const p = (await getT()).harvests.photos;
  return (
    <Link href={`/harvests/${harvestId}/record`} className="group inline-flex items-center gap-2" title={p.view(photos.length)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(photos[0].id, true)} alt="" loading="lazy" className="h-9 w-9 rounded-lg object-cover ring-1 ring-gray-200" />
      <span className="inline-flex items-center gap-1 text-xs text-gray-500 group-hover:text-green-700">
        <Camera className="h-3.5 w-3.5" />
        {photos.length}
      </span>
    </Link>
  );
}
