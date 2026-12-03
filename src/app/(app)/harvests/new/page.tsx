import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { cropLabel } from "@/lib/crops";
import { getT } from "@/i18n/server";
import { ScheduleHarvestForm } from "../harvest-forms";

export async function generateMetadata() {
  return { title: (await getT()).harvests.form.newTitle };
}

export default async function NewHarvestPage({ searchParams }: { searchParams: Promise<{ cropId?: string }> }) {
  const { cropId } = await searchParams;
  const t = await getT();
  const crops = await prisma.crop.findMany({
    where: { status: { in: ["GROWING", "HARVESTING"] } },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageHeader title={t.harvests.form.newTitle} description={t.harvests.form.newDescription} />
      <Card className="max-w-3xl">
        <CardContent className="pt-5">
          <ScheduleHarvestForm
            crops={crops.map((c) => ({ id: c.id, label: cropLabel(c, t.locale) }))}
            defaultCropId={cropId}
          />
        </CardContent>
      </Card>
    </>
  );
}
