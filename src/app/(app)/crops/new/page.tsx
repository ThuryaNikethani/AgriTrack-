import { differenceInCalendarDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { addDays, formatDate, startOfToday } from "@/lib/utils";
import { DEFAULT_SEASON_DAYS, findVegetable } from "@/lib/vegetables";
import { CropForm, type NewSeasonTemplate } from "../crop-form";

export const metadata = { title: "Add crop" };

export default async function NewCropPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const previous = from ? await prisma.crop.findUnique({ where: { id: from } }) : null;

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
      previousLabel: `${previous.name}${previous.bedLocation ? ` (${previous.bedLocation})` : ""}, planted ${formatDate(previous.plantedDate)}`,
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
        title={previous ? "Start new season" : "Add crop"}
        description={
          previous
            ? "Plant the next crop cycle in this bed. The first harvest is scheduled automatically."
            : "Register a new crop cycle. The first harvest is scheduled automatically."
        }
      />
      <Card className="max-w-3xl">
        <CardContent className="pt-5">
          <CropForm template={template} />
        </CardContent>
      </Card>
    </>
  );
}
