import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { BatchForm } from "../../batch-form";

export const metadata = { title: "Edit batch" };

export default async function EditBatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const batch = await prisma.batch.findUnique({ where: { id } });
  if (!batch) notFound();

  return (
    <>
      <PageHeader title={`Edit ${batch.name}`} />
      <Card className="max-w-3xl">
        <CardContent className="pt-5">
          <BatchForm batch={batch} />
        </CardContent>
      </Card>
    </>
  );
}
