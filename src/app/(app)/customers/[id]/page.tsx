import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HandCoins, Scale, Wallet, WalletCards } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { CropCell } from "@/components/crop-avatar";
import { DeleteButton } from "@/components/form-helpers";
import { PaymentForm } from "@/components/payment-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { paymentStatusVariant, saleBalance } from "@/lib/customers";
import { cn, toDateInput, toNumber } from "@/lib/utils";
import { EditPaymentButton } from "@/components/edit-payment-button";
import { getT } from "@/i18n/server";
import { deletePayment } from "../../sales/actions";
import { deleteCustomer, recordCustomerPayment } from "../actions";
import { CustomerForm } from "../customer-form";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const c = await prisma.customer.findUnique({ where: { id: (await params).id }, select: { name: true } });
  return { title: c?.name ?? (await getT()).customers.title };
}

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      sales: {
        orderBy: { saleDate: "desc" },
        include: {
          crop: { select: { id: true, name: true, bedLocation: true } },
          harvest: { select: { id: true, actualDate: true } },
          payments: { orderBy: { date: "asc" } },
        },
      },
    },
  });
  if (!customer) notFound();
  const t = await getT();
  const c = t.customers;
  const money = t.fmt.currency;

  const rows = customer.sales.map((s) => ({ ...s, ...saleBalance(s) }));
  const total = rows.reduce((s, r) => s + r.total, 0);
  const paid = rows.reduce((s, r) => s + r.paid, 0);
  const balance = rows.reduce((s, r) => s + r.balance, 0);
  const kg = rows.reduce((s, r) => s + r.quantityKg, 0);
  // Only plain fields go to the client form.
  const fields = { id: customer.id, name: customer.name, type: customer.type, phone: customer.phone, notes: customer.notes, active: customer.active };

  return (
    <>
      <PageHeader
        title={customer.name}
        eyebrow={t.common.customerType[customer.type]}
        description={[customer.phone, customer.notes].filter(Boolean).join(" · ") || undefined}
        actions={
          <span className="rounded-lg bg-white">
            <DeleteButton action={deleteCustomer} pin="customer" id={customer.id} confirmText={c.detail.deleteConfirm} />
          </span>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={c.detail.bought} value={t.fmt.kg(kg)} hint={c.detail.purchasesHint(rows.length)} icon={Scale} />
        <StatCard label={c.cols.total} value={money(total)} icon={HandCoins} tone="gold" />
        <StatCard label={c.cols.paid} value={money(paid)} icon={Wallet} tone="green" />
        <StatCard label={c.cols.balance} value={money(balance)} icon={WalletCards} tone={balance > 0 ? "red" : "gray"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle icon={HandCoins}>{c.detail.salesTitle}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.cols.date}</TH>
                <TH>{c.cols.crop}</TH>
                <TH className="text-right">{c.cols.kg}</TH>
                <TH className="text-right">{c.cols.total}</TH>
                <TH className="text-right">{c.cols.paid}</TH>
                <TH className="text-right">{c.cols.balance}</TH>
                <TH>{c.cols.status}</TH>
              </tr>
            </THead>
            <TBody>
              {rows.length === 0 && <EmptyRow colSpan={7} message={c.detail.noSales} />}
              {rows.map((s) => (
                <Fragment key={s.id}>
                  <TR>
                    <TD>
                      <Link href={`/sales/${s.id}`} className="text-green-700 hover:underline">
                        {t.fmt.date(s.saleDate)}
                      </Link>
                    </TD>
                    <TD>
                      <CropCell
                        id={s.crop.id}
                        name={s.crop.name}
                        sub={s.harvest?.actualDate ? `${c.cols.harvest}: ${t.fmt.date(s.harvest.actualDate)}` : s.crop.bedLocation}
                      />
                    </TD>
                    <TD className="text-right">{t.fmt.kg(s.quantityKg)}</TD>
                    <TD className="text-right">{money(s.total)}</TD>
                    <TD className="text-right">{money(s.paid)}</TD>
                    <TD className={cn("text-right font-semibold", s.balance > 0 ? "text-red-600" : "text-green-700")}>
                      {money(s.balance)}
                    </TD>
                    <TD>
                      <Badge variant={paymentStatusVariant[s.status]}>{c.status[s.status]}</Badge>
                    </TD>
                  </TR>
                  {s.payments.map((p) => (
                    <TR key={p.id} className="bg-gray-50/60 text-xs">
                      <TD />
                      <TD colSpan={3} className="text-gray-500">
                        ↳ {t.fmt.date(p.date)} · {c.methods[p.method]}
                        {p.note ? ` · ${p.note}` : ""}
                      </TD>
                      <TD className="text-right text-green-700">{money(p.amount)}</TD>
                      <TD colSpan={2}>
                        <div className="flex gap-1">
                          <EditPaymentButton
                            payment={{ id: p.id, date: toDateInput(p.date), amount: toNumber(p.amount), method: p.method, note: p.note }}
                          />
                          <DeleteButton action={deletePayment} pin="payment" id={p.id} confirmText={c.payment.deleteConfirm} />
                        </div>
                      </TD>
                    </TR>
                  ))}
                </Fragment>
              ))}
            </TBody>
          </Table>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle icon={Wallet}>{c.detail.payTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {balance > 0 ? (
                <>
                  <p className="text-sm font-semibold text-red-600">{c.detail.owes(money(balance))}</p>
                  <p className="text-xs text-gray-500">{c.detail.payHint}</p>
                  <PaymentForm action={recordCustomerPayment} idName="customerId" idValue={customer.id} balance={balance} />
                </>
              ) : (
                <p className="text-sm text-green-700">{c.detail.nothingOwed}</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{c.editTitle}</CardTitle>
            </CardHeader>
            <CardContent>
              <CustomerForm customer={fields} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
