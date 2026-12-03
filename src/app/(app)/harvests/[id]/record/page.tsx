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
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { paymentStatusVariant, saleBalance } from "@/lib/customers";

export async function generateMetadata() {
  return { title: (await getT()).harvests.form.recordMeta };
}

export default async function RecordHarvestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const harvest = await prisma.harvest.findUnique({
    where: { id },
    include: {
      crop: true,
      photos: { select: { id: true }, orderBy: { createdAt: "asc" } },
      sales: {
        orderBy: { saleDate: "asc" },
        include: { customer: { select: { id: true, name: true } }, payments: { select: { amount: true } } },
      },
    },
  });
  if (!harvest) notFound();
  const t = await getT();
  const f = t.harvests.form;
  const sold = harvest.sales.map((s) => ({ ...s, ...saleBalance(s) }));
  const soldLeft = Math.max(0, (harvest.actualQuantityKg ?? 0) - sold.reduce((n, s) => n + s.quantityKg, 0));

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

      {harvest.actualQuantityKg != null && (
        <Card className="mt-6 max-w-5xl">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              {t.customers.harvestSales.title}
              <span className="flex items-center gap-3 text-sm font-normal text-gray-600">
                {t.customers.harvestSales.remaining(t.fmt.kg(soldLeft))}
                {soldLeft > 0 && (
                  <Link
                    href={`/sales?cropId=${harvest.cropId}&harvestId=${harvest.id}`}
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    <Plus /> {t.customers.harvestSales.sell}
                  </Link>
                )}
              </span>
            </CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{t.customers.cols.date}</TH>
                <TH>{t.customers.cols.name}</TH>
                <TH className="text-right">{t.customers.cols.kg}</TH>
                <TH className="text-right">{t.customers.cols.total}</TH>
                <TH className="text-right">{t.customers.cols.paid}</TH>
                <TH className="text-right">{t.customers.cols.balance}</TH>
                <TH>{t.customers.cols.status}</TH>
              </tr>
            </THead>
            <TBody>
              {sold.length === 0 && <EmptyRow colSpan={7} message={t.customers.harvestSales.empty} />}
              {sold.map((s) => (
                <TR key={s.id}>
                  <TD>
                    <Link href={`/sales/${s.id}`} className="text-green-700 hover:underline">
                      {t.fmt.date(s.saleDate)}
                    </Link>
                  </TD>
                  <TD>
                    <Link href={`/customers/${s.customer.id}`} className="font-medium hover:text-green-700 hover:underline">
                      {s.customer.name}
                    </Link>
                  </TD>
                  <TD className="text-right">{t.fmt.kg(s.quantityKg)}</TD>
                  <TD className="text-right">{t.fmt.currency(s.total)}</TD>
                  <TD className="text-right">{t.fmt.currency(s.paid)}</TD>
                  <TD className={s.balance > 0 ? "text-right font-semibold text-red-600" : "text-right font-semibold text-green-700"}>
                    {t.fmt.currency(s.balance)}
                  </TD>
                  <TD>
                    <Badge variant={paymentStatusVariant[s.status]}>{t.customers.status[s.status]}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </>
  );
}
