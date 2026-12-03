import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { HarvestTimingBadge } from "@/components/harvest-badges";
import { toDateInput } from "@/lib/utils";
import { cropName } from "@/lib/vegetables";
import { getT } from "@/i18n/server";
import { RecordHarvestForm } from "../../harvest-forms";
import { HarvestPhotoGallery } from "@/components/harvest-photos";

export async function generateMetadata() {
  return { title: (await getT()).harvests.form.recordMeta };
}

export default async function RecordHarvestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const harvest = await prisma.harvest.findUnique({
    where: { id },
    include: { crop: true, photos: { select: { id: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!harvest) notFound();
  const t = await getT();
  const f = t.harvests.form;

  return (
    <>
      <PageHeader title={f.recordTitle(cropName(harvest.crop.name, t.locale))} />
      <Card className="max-w-3xl">
        <CardContent className="space-y-5 pt-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md bg-gray-50 p-3 text-sm">
            <span>
              {f.scheduledLabel}: <strong>{t.fmt.date(harvest.scheduledDate)}</strong>
            </span>
            <span>
              {f.expectedLabel}: <strong>{t.fmt.kg(harvest.expectedQuantityKg)}</strong>
            </span>
            <HarvestTimingBadge harvest={harvest} />
          </div>
          {harvest.photos.length > 0 && (
            <div>
              <p className="mb-2 text-[14px] font-semibold text-gray-700">{t.harvests.photos.title}</p>
              <HarvestPhotoGallery photos={harvest.photos} />
            </div>
          )}
          <RecordHarvestForm
            harvestId={harvest.id}
            defaultDate={toDateInput(harvest.actualDate ?? new Date())}
            defaultQuantity={harvest.actualQuantityKg ?? undefined}
            defaultNotes={harvest.notes ?? undefined}
            photoCount={harvest.photos.length}
          />
        </CardContent>
      </Card>
    </>
  );
}
