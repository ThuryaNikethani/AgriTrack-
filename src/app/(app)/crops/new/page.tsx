import { differenceInCalendarDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { addDays, startOfToday } from "@/lib/utils";
import { DEFAULT_SEASON_DAYS, cropName, findVegetable } from "@/lib/vegetables";
import { getT } from "@/i18n/server";
import { getBatchOptions } from "@/lib/batches";
import { cropFormSuggestions } from "@/lib/suggestions";
import { CropForm, type NewSeasonTemplate } from "../crop-form";

export async function generateMetadata() {
  return { title: (await getT()).crops.form.newTitle };
}

export default async function NewCropPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; batchId?: string }>;
}) {
  const { from, batchId } = await searchParams;
  const t = await getT();
  const f = t.crops.form;
  const [previous, batches, suggestions] = await Promise.all([
    from ? prisma.crop.findUnique({ where: { id: from } }) : null,
    getBatchOptions(),
    cropFormSuggestions(),
  ]);

  // A new season goes into a batch started after the previous crop was planted,
  // or into a new batch when there is none yet.
  let defaultBatchId = batches.some((b) => b.id === batchId) ? batchId : undefined;
  if (!defaultBatchId && previous) {
    const newer = batches.find((b) => b.startDate > previous.plantedDate);
    defaultBatchId = newer?.id ?? "new";
  }

  let template: NewSeasonTemplate | undefined;
  if (previous) {
    // Same bed and vegetable, planted today, with the same timings as the last cycle.
    const planted = startOfToday();
    const daysToHarvest =
      findVegetable(previous.name)?.daysToHarvest ??
      differenceInCalendarDays(previous.expectedHarvestDate, previous.plantedDate);
    const seasonDays = previous.seasonEndDate
      ? differenceInCalendarDays(previous.seasonEndDate, previous.plantedDate)
      : DEFAULT_SEASON_DAYS;
    template = {
      previousCropId: previous.id,
      previousLabel: f.previousLabel(cropName(previous.name, t.locale), previous.bedLocation, t.fmt.date(previous.plantedDate)),
      values: {
        name: previous.name,
        scientificName: previous.scientificName,
        variety: previous.variety,
        bedLocation: previous.bedLocation,
        plantedQuantity: previous.plantedQuantity,
        expectedYieldKg: previous.expectedYieldKg,
        harvestIntervalDays: previous.harvestIntervalDays,
        plantedDate: planted,
        expectedHarvestDate: addDays(planted, daysToHarvest),
        seasonEndDate: previous.harvestIntervalDays ? addDays(planted, seasonDays) : null,
      },
    };
  }

  return (
    <>
      <PageHeader
        title={previous ? f.seasonTitle : f.newTitle}
        description={previous ? f.seasonDescription : f.newDescription}
      />
      <Card className="max-w-3xl">
        <CardContent className="pt-5">
          <CropForm
            template={template}
            batches={batches.map(({ id, label }) => ({ id, label }))}
            defaultBatchId={defaultBatchId}
            suggestions={suggestions}
          />
        </CardContent>
      </Card>
    </>
  );
}
