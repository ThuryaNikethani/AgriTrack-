import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { suggestNewBatch } from "@/lib/batches";
import { BatchForm } from "../batch-form";

export const metadata = { title: "New batch" };

export default async function NewBatchPage() {
  const defaults = await suggestNewBatch();
  return (
    <>
      <PageHeader title="New batch" description="A batch is one round of planting. Add its crops after creating it." />
      <Card className="max-w-3xl">
        <CardContent className="pt-5">
          <BatchForm defaults={defaults} />
        </CardContent>
      </Card>
    </>
  );
}
