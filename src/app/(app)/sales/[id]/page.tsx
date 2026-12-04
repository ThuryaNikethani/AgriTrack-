import Link from "next/link";
import { notFound } from "next/navigation";
import { HandCoins, Wallet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { DeleteButton } from "@/components/form-helpers";
import { PaymentForm } from "@/components/payment-form";
import { EditPaymentButton } from "@/components/edit-payment-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getCustomerOptions, paymentStatusVariant, saleBalance } from "@/lib/customers";
import { toDateInput, toNumber } from "@/lib/utils";
import { Pencil } from "lucide-react";
import { EditSaleForm } from "../edit-sale-form";
import { cropName } from "@/lib/vegetables";
import { getT } from "@/i18n/server";
import { deletePayment, deleteSaleAndReturn, recordSalePayment } from "../actions";

export async function generateMetadata() {
  return { title: (await getT()).customers.sale.detailTitle };
}

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      crop: { select: { id: true, name: true, bedLocation: true } },
      customer: { select: { id: true, name: true, phone: true } },
      harvest: { select: { id: true, actualDate: true } },
      payments: { orderBy: { date: "asc" } },
    },
  });
  if (!sale) notFound();
  const [customers, cropHarvests] = await Promise.all([
    getCustomerOptions(),
    prisma.harvest.findMany({
      where: { cropId: sale.cropId, actualDate: { not: null } },
      orderBy: { actualDate: "desc" },
      select: { id: true, actualDate: true, actualQuantityKg: true, sales: { where: { id: { not: sale.id } }, select: { quantityKg: true } } },
    }),
  ]);
  // The sale's own customer stays in the list even if it was made inactive.
  if (!customers.some((x) => x.id === sale.customerId)) {
    customers.push({ id: sale.customer.id, name: sale.customer.name, type: sale.customerType, phone: sale.customer.phone });
  }
  const harvestChoices = cropHarvests.map((h) => ({
    id: h.id,
    date: h.actualDate!.toISOString(),
    availableKg: Math.max(0, Math.round(((h.actualQuantityKg ?? 0) - h.sales.reduce((n, s) => n + s.quantityKg, 0)) * 1000) / 1000),
  }));
  const t = await getT();
  const c = t.customers;
  const money = t.fmt.currency;
  const b = saleBalance(sale);
  const crop = cropName(sale.crop.name, t.locale);

  const details: [string, React.ReactNode][] = [
    [c.cols.date, t.fmt.date(sale.saleDate)],
    [
      c.cols.name,
      <Link key="c" href={`/customers/${sale.customer.id}`} className="text-green-700 hover:underline">
        {sale.customer.name}
      </Link>,
    ],
    [
      c.cols.crop,
      <Link key="v" href={`/crops/${sale.crop.id}`} className="text-green-700 hover:underline">
        {crop}
      </Link>,
    ],
    [
      c.cols.harvest,
      sale.harvest?.actualDate ? (
        <Link key="h" href={`/harvests/${sale.harvest.id}/record`} className="text-green-700 hover:underline">
          {t.fmt.date(sale.harvest.actualDate)}
        </Link>
      ) : (
        "-"
      ),
    ],
    [c.cols.kg, t.fmt.kg(sale.quantityKg)],
    [t.sales.cols.unitPrice, money(sale.unitPrice)],
    [c.cols.total, money(b.total)],
    [c.cols.paid, money(b.paid)],
    [c.cols.balance, <strong key="bal" className={b.balance > 0 ? "text-red-600" : "text-green-700"}>{money(b.balance)}</strong>],
    [t.common.words.notes, sale.notes ?? "-"],
  ];

  return (
    <>
      <PageHeader
        title={`${crop} · ${sale.customer.name}`}
        eyebrow={c.sale.detailTitle}
        actions={
          <>
            <Badge variant={paymentStatusVariant[b.status]} className="bg-white">
              {c.status[b.status]}
            </Badge>
            <span className="rounded-lg bg-white">
              <DeleteButton action={deleteSaleAndReturn} pin="sale" id={sale.id} confirmText={t.sales.deleteConfirm} />
            </span>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle icon={HandCoins}>{c.sale.detailTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-gray-100 text-sm">
              {details.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="text-right font-medium text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle icon={Wallet}>{c.sale.payments}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.cols.date}</TH>
                <TH>{c.cols.method}</TH>
                <TH>{c.cols.note}</TH>
                <TH className="text-right">{c.cols.amount}</TH>
                <TH />
              </tr>
            </THead>
            <TBody>
              {sale.payments.length === 0 && <EmptyRow colSpan={5} message={c.sale.noPayments} />}
              {sale.payments.map((p) => (
                <TR key={p.id}>
                  <TD>{t.fmt.date(p.date)}</TD>
                  <TD>{c.methods[p.method]}</TD>
                  <TD>{p.note ?? "-"}</TD>
                  <TD className="text-right font-medium">{money(p.amount)}</TD>
                  <TD>
                    <div className="flex justify-end gap-1">
                      <EditPaymentButton
                        payment={{ id: p.id, date: toDateInput(p.date), amount: toNumber(p.amount), method: p.method, note: p.note }}
                      />
                      <DeleteButton action={deletePayment} pin="payment" id={p.id} confirmText={c.payment.deleteConfirm} />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {b.balance > 0 && (
            <CardContent className="border-t border-gray-100">
              <p className="mb-3 text-sm font-semibold text-gray-900">{c.sale.addPayment}</p>
              <PaymentForm action={recordSalePayment} idName="saleId" idValue={sale.id} balance={b.balance} />
            </CardContent>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle icon={Pencil}>{c.sale.editTitle}</CardTitle>
          </CardHeader>
          <CardContent className="max-w-2xl">
            <EditSaleForm
              sale={{
                id: sale.id,
                customerId: sale.customerId,
                harvestId: sale.harvestId,
                saleDate: toDateInput(sale.saleDate),
                quantityKg: sale.quantityKg,
                unitPrice: toNumber(sale.unitPrice),
                notes: sale.notes,
              }}
              customers={customers}
              harvests={harvestChoices}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
