import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getBatchOptions } from "@/lib/batches";
import { cropFormSuggestions } from "@/lib/suggestions";
import { CropForm } from "../../crop-form";
import { cropName } from "@/lib/vegetables";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getT()).crops.form.editMeta };
}

export default async function EditCropPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [crop, batches, suggestions] = await Promise.all([
    prisma.crop.findUnique({ where: { id } }),
    getBatchOptions(),
    cropFormSuggestions(),
  ]);
  if (!crop) notFound();
  const t = await getT();

  return (
    <>
      <PageHeader title={t.crops.form.editTitle(cropName(crop.name, t.locale))} />
      <Card className="max-w-3xl">
        <CardContent className="pt-5">
          <CropForm crop={crop} batches={batches.map(({ id, label }) => ({ id, label }))} suggestions={suggestions} />
        </CardContent>
      </Card>
    </>
  );
}
