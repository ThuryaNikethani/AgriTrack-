import Link from "next/link";
import { HandCoins, Wallet, WalletCards, Building2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { CropCell } from "@/components/crop-avatar";
import { StatCard } from "@/components/stat-card";
import { DateRangeFilter } from "@/components/date-range-filter";
import { FilterTabs } from "@/components/filter-tabs";
import { DeleteButton } from "@/components/form-helpers";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { cropLabel } from "@/lib/crops";
import { parseDateRange } from "@/lib/date-range";
import { getCropStock } from "@/lib/sales";
import { getCustomerOptions, paymentStatusVariant, saleBalance, type PaymentStatus } from "@/lib/customers";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { deleteSale } from "./actions";
import { SaleForm } from "./sale-form";

export async function generateMetadata() {
  return { title: (await getT()).sales.shortTitle };
}

const CUSTOMER_TYPES = ["VILLA", "TEA_FACTORY", "EXTERNAL"] as const;
type CustomerTypeValue = (typeof CUSTOMER_TYPES)[number];
const STATUSES = ["UNPAID", "PARTLY_PAID", "PAID"] as const;

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; customer?: string; status?: string; cropId?: string; harvestId?: string }>;
}) {
  const params = await searchParams;
  const range = parseDateRange(params);
  const t = await getT();
  const c = t.sales;
  const cu = t.customers;
  const { currency: money, date: formatDate, kg: formatKg } = t.fmt;
  const customerType = CUSTOMER_TYPES.includes(params.customer as CustomerTypeValue)
    ? (params.customer as CustomerTypeValue)
    : undefined;
  const status = STATUSES.includes(params.status as PaymentStatus) ? (params.status as PaymentStatus) : undefined;

  const [sales, stock, customers, harvests] = await Promise.all([
    prisma.sale.findMany({
      where: { saleDate: { gte: range.from, lte: range.to }, customerType },
      orderBy: [{ saleDate: "desc" }, { createdAt: "desc" }],
      include: {
        crop: { select: { id: true, name: true, variety: true, bedLocation: true } },
        customer: { select: { id: true, name: true } },
        payments: { select: { amount: true } },
      },
    }),
    getCropStock(),
    getCustomerOptions(),
    prisma.harvest.findMany({
      where: { actualDate: { not: null }, actualQuantityKg: { gt: 0 } },
      orderBy: { actualDate: "desc" },
      take: 200,
      select: { id: true, cropId: true, actualDate: true, actualQuantityKg: true, sales: { select: { quantityKg: true } } },
    }),
  ]);

  const all = sales.map((s) => ({ ...s, ...saleBalance(s) }));
  const rows = status ? all.filter((s) => s.status === status) : all;
  const sum = (f: (s: (typeof all)[number]) => number) => all.reduce((n, s) => n + f(s), 0);
  const inStock = stock.filter((s) => s.harvestedKg > 0);
  const harvestOptions = harvests.map((h) => ({
    id: h.id,
    cropId: h.cropId,
    date: h.actualDate!.toISOString(),
    availableKg: Math.max(0, Math.round(((h.actualQuantityKg ?? 0) - h.sales.reduce((n, s) => n + s.quantityKg, 0)) * 1000) / 1000),
  }));

  // Keeps the dates and customer type when the payment status tab changes.
  const statusHref = (s?: PaymentStatus) => {
    const q = new URLSearchParams();
    if (params.from) q.set("from", params.from);
    if (params.to) q.set("to", params.to);
    if (customerType) q.set("customer", customerType);
    if (s) q.set("status", s);
    return q.size ? `/sales?${q}` : "/sales";
  };

  return (
    <>
      <PageHeader title={c.title} description={c.description} />

      <DateRangeFilter
        from={range.fromInput}
        to={range.toInput}
        hidden={status ? { status } : undefined}
        select={{
          name: "customer",
          label: c.soldTo,
          value: customerType,
          options: CUSTOMER_TYPES.map((type) => ({ value: type, label: t.common.customerType[type] })),
        }}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={c.stats.total} value={money(sum((s) => s.total))} hint={c.stats.soldKg(formatKg(sum((s) => s.quantityKg)))} icon={HandCoins} tone="gold" />
        <StatCard label={cu.stats.received} value={money(sum((s) => s.paid))} icon={Wallet} tone="green" />
        <StatCard
          label={cu.stats.toCollect}
          value={money(sum((s) => s.balance))}
          hint={cu.stats.toCollectHint}
          icon={WalletCards}
          tone={sum((s) => s.balance) > 0 ? "red" : "gray"}
          href="/customers#customer-list"
        />
        <StatCard label={c.stats.villa} value={money(sum((s) => (s.customerType === "VILLA" ? s.total : 0)))} icon={Building2} tone="sky" />
      </div>

      <div id="sales-list" className="scroll-mt-24" />
      <FilterTabs
        className="mb-6"
        tabs={[
          { href: statusHref(), label: cu.statusFilter.all, active: !status, count: all.length },
          ...STATUSES.map((s) => ({
            href: statusHref(s),
            label: cu.statusFilter[s],
            active: status === s,
            count: all.filter((x) => x.status === s).length,
          })),
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{c.listTitle}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.date}</TH>
                  <TH>{c.cols.vegetable}</TH>
                  <TH>{cu.cols.name}</TH>
                  <TH className="text-right">{c.cols.quantity}</TH>
                  <TH className="text-right">{c.cols.total}</TH>
                  <TH className="text-right">{cu.cols.paid}</TH>
                  <TH className="text-right">{cu.cols.balance}</TH>
                  <TH>{cu.cols.status}</TH>
                  <TH />
                </tr>
              </THead>
              <TBody>
                {rows.length === 0 && <EmptyRow colSpan={9} message={c.empty} />}
                {rows.map((s) => (
                  <TR key={s.id}>
                    <TD>
                      <Link href={`/sales/${s.id}`} className="text-green-700 hover:underline">
                        {formatDate(s.saleDate)}
                      </Link>
                    </TD>
                    <TD>
                      <CropCell id={s.crop.id} name={s.crop.name} sub={s.crop.bedLocation} />
                    </TD>
                    <TD>
                      <Link href={`/customers/${s.customer.id}`} className="font-medium text-gray-900 hover:text-green-700 hover:underline">
                        {s.customer.name}
                      </Link>
                      <span className="block text-xs text-gray-500">{t.common.customerTypeShort[s.customerType]}</span>
                    </TD>
                    <TD className="text-right">{formatKg(s.quantityKg)}</TD>
                    <TD className="text-right font-medium">{money(s.total)}</TD>
                    <TD className="text-right">{money(s.paid)}</TD>
                    <TD className={cn("text-right font-semibold", s.balance > 0 ? "text-red-600" : "text-green-700")}>
                      {money(s.balance)}
                    </TD>
                    <TD>
                      <Link href={`/sales/${s.id}`}>
                        <Badge variant={paymentStatusVariant[s.status]}>{cu.status[s.status]}</Badge>
                      </Link>
                    </TD>
                    <TD>
                      <DeleteButton action={deleteSale} pin="sale" id={s.id} confirmText={c.deleteConfirm} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{c.stockTitle}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.crop}</TH>
                  <TH className="text-right">{c.cols.harvested}</TH>
                  <TH className="text-right">{c.cols.sold}</TH>
                  <TH className="text-right">{c.cols.remaining}</TH>
                </tr>
              </THead>
              <TBody>
                {inStock.length === 0 && <EmptyRow colSpan={4} message={c.stockEmpty} />}
                {inStock.map((s) => (
                  <TR key={s.cropId}>
                    <TD>{cropLabel(s, t.locale)}</TD>
                    <TD className="text-right">{formatKg(s.harvestedKg)}</TD>
                    <TD className="text-right">{formatKg(s.soldKg)}</TD>
                    <TD className="text-right font-medium">{formatKg(s.availableKg)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{c.recordTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <SaleForm
              crops={inStock.map((s) => ({ id: s.cropId, label: cropLabel(s, t.locale), availableKg: s.availableKg }))}
              harvests={harvestOptions}
              customers={customers}
              defaultCropId={params.cropId}
              defaultHarvestId={params.harvestId}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
