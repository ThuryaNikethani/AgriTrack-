import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { StockBadge } from "@/components/stock-badge";
import { DeleteButton } from "@/components/form-helpers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { cropLabel } from "@/lib/crops";
import { getT } from "@/i18n/server";
import { fertilizerFormSuggestions } from "@/lib/suggestions";
import { deleteFertilizer, deletePurchase, deleteUsage } from "../actions";
import { FertilizerForm, PurchaseForm, UsageForm } from "../fertilizer-forms";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const f = await prisma.fertilizer.findUnique({ where: { id: (await params).id }, select: { name: true } });
  return { title: f?.name ?? (await getT()).fertilizers.shortTitle };
}

export default async function FertilizerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const c = t.fertilizers;
  const { currency: formatCurrency, date: formatDate, number: formatNumber } = t.fmt;
  const [fertilizer, crops, suggestions] = await Promise.all([
    prisma.fertilizer.findUnique({
      where: { id },
      include: {
        usages: { orderBy: { date: "desc" }, include: { crop: true } },
        purchases: { orderBy: { date: "desc" } },
      },
    }),
    prisma.crop.findMany({
      where: { status: { in: ["GROWING", "HARVESTING"] } },
      orderBy: { name: "asc" },
    }),
    fertilizerFormSuggestions(),
  ]);
  if (!fertilizer) notFound();

  const totalUsed = fertilizer.usages.reduce((s, u) => s + u.quantity, 0);
  // Only plain fields go to the client form (purchases contain Decimal values).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { usages, purchases, ...fertilizerFields } = fertilizer;

  return (
    <>
      <PageHeader
        title={fertilizer.name}
        description={c.detail.summary(t.common.fertilizerType[fertilizer.type], formatNumber(totalUsed), fertilizer.unit)}
        actions={
          <>
            <span className="rounded-lg bg-white">
              <DeleteButton
                action={deleteFertilizer} pin="fertilizer"
                id={fertilizer.id}
                confirmText={c.detail.deleteConfirm}
              />
            </span>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border border-gray-200 bg-white p-4">
        <div>
          <p className="text-xs uppercase text-gray-500">{c.detail.currentStock}</p>
          <p className="text-2xl font-bold">
            {formatNumber(fertilizer.currentStock)} {fertilizer.unit}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase text-gray-500">{c.detail.reorderLevel}</p>
          <p className="text-lg font-semibold">
            {formatNumber(fertilizer.reorderLevel)} {fertilizer.unit}
          </p>
        </div>
        <StockBadge quantity={fertilizer.currentStock} reorderLevel={fertilizer.reorderLevel} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{c.detail.usageHistory}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.date}</TH>
                  <TH>{c.cols.crop}</TH>
                  <TH className="text-right">{c.cols.quantity}</TH>
                  <TH>{c.cols.notes}</TH>
                  <TH />
                </tr>
              </THead>
              <TBody>
                {fertilizer.usages.length === 0 && <EmptyRow colSpan={5} />}
                {fertilizer.usages.map((u) => (
                  <TR key={u.id}>
                    <TD>{formatDate(u.date)}</TD>
                    <TD>
                      <Link href={`/crops/${u.crop.id}`} className="text-green-700 hover:underline">
                        {cropLabel(u.crop, t.locale)}
                      </Link>
                    </TD>
                    <TD className="text-right">
                      {formatNumber(u.quantity)} {fertilizer.unit}
                    </TD>
                    <TD className="max-w-xs truncate">{u.notes ?? "-"}</TD>
                    <TD>
                      <DeleteButton action={deleteUsage} pin="fertilizerUsage" id={u.id} confirmText={c.detail.deleteUsage} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{c.detail.purchases}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.date}</TH>
                  <TH className="text-right">{c.cols.quantity}</TH>
                  <TH className="text-right">{c.cols.cost}</TH>
                  <TH />
                </tr>
              </THead>
              <TBody>
                {fertilizer.purchases.length === 0 && <EmptyRow colSpan={4} />}
                {fertilizer.purchases.map((p) => (
                  <TR key={p.id}>
                    <TD>{formatDate(p.date)}</TD>
                    <TD className="text-right">
                      {formatNumber(p.quantity)} {fertilizer.unit}
                    </TD>
                    <TD className="text-right">{formatCurrency(p.totalCost)}</TD>
                    <TD>
                      <DeleteButton
                        action={deletePurchase} pin="fertilizerPurchase"
                        id={p.id}
                        confirmText={c.detail.deletePurchase}
                      />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{c.detail.details}</CardTitle>
            </CardHeader>
            <CardContent>
              <FertilizerForm fertilizer={fertilizerFields} suggestions={suggestions} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{c.detail.recordUsage}</CardTitle>
            </CardHeader>
            <CardContent>
              <UsageForm
                fertilizerId={fertilizer.id}
                unit={fertilizer.unit}
                crops={crops.map((c) => ({ id: c.id, label: cropLabel(c, t.locale) }))}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{c.detail.restock}</CardTitle>
            </CardHeader>
            <CardContent>
              <PurchaseForm fertilizerId={fertilizer.id} unit={fertilizer.unit} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
