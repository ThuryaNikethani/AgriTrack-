import Link from "next/link";
import { HandCoins, Users, Wallet, WalletCards } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getCustomerSummaries } from "@/lib/customers";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { CustomerForm } from "./customer-form";

export async function generateMetadata() {
  return { title: (await getT()).customers.title };
}

export default async function CustomersPage() {
  const t = await getT();
  const c = t.customers;
  const money = t.fmt.currency;
  const list = await getCustomerSummaries();
  const totals = list.reduce(
    (s, x) => ({ total: s.total + x.total, paid: s.paid + x.paid, balance: s.balance + x.balance }),
    { total: 0, paid: 0, balance: 0 },
  );

  return (
    <>
      <PageHeader title={c.title} description={c.description} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={c.stats.customers} value={list.filter((x) => x.active).length} icon={Users} />
        <StatCard label={c.stats.sold} value={money(totals.total)} icon={HandCoins} tone="gold" href="/sales#sales-list" />
        <StatCard label={c.stats.received} value={money(totals.paid)} icon={Wallet} tone="green" />
        <StatCard
          label={c.stats.toCollect}
          value={money(totals.balance)}
          hint={c.stats.toCollectHint}
          icon={WalletCards}
          tone={totals.balance > 0 ? "red" : "gray"}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card id="customer-list" className="scroll-mt-24 xl:col-span-2">
          <CardHeader>
            <CardTitle icon={Users}>{c.title}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.cols.name}</TH>
                <TH>{c.cols.type}</TH>
                <TH className="text-right">{c.cols.kg}</TH>
                <TH className="text-right">{c.cols.total}</TH>
                <TH className="text-right">{c.cols.paid}</TH>
                <TH className="text-right">{c.cols.balance}</TH>
                <TH>{c.cols.lastPurchase}</TH>
              </tr>
            </THead>
            <TBody>
              {list.length === 0 && <EmptyRow colSpan={7} message={c.empty} />}
              {list.map((x) => (
                <TR key={x.id} className={x.active ? "" : "opacity-60"}>
                  <TD>
                    <Link href={`/customers/${x.id}`} className="font-semibold text-green-700 hover:underline">
                      {x.name}
                    </Link>
                    {x.phone && <span className="block text-xs text-gray-500">{x.phone}</span>}
                    {!x.active && <Badge className="ml-1">{c.inactive}</Badge>}
                  </TD>
                  <TD>{t.common.customerTypeShort[x.type]}</TD>
                  <TD className="text-right">{t.fmt.kg(x.kg)}</TD>
                  <TD className="text-right">{money(x.total)}</TD>
                  <TD className="text-right">{money(x.paid)}</TD>
                  <TD className={cn("text-right font-semibold", x.balance > 0 ? "text-red-600" : "text-green-700")}>
                    {money(x.balance)}
                  </TD>
                  <TD>{t.fmt.date(x.lastPurchase)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{c.addTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <CustomerForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
