import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { suggestNewBatch } from "@/lib/batches";
import { BatchForm } from "../batch-form";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getT()).batches.form.newTitle };
}

export default async function NewBatchPage() {
  const t = await getT();
  const defaults = await suggestNewBatch(new Date(), t.locale);
  return (
    <>
      <PageHeader title={t.batches.form.newTitle} description={t.batches.form.newDescription} />
      <Card className="max-w-3xl">
        <CardContent className="pt-5">
          <BatchForm defaults={defaults} />
        </CardContent>
      </Card>
    </>
  );
}
