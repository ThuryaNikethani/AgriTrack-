import Link from "next/link";
import { Receipt } from "lucide-react";
import type { ExpenseCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { DateRangeFilter } from "@/components/date-range-filter";
import { DeleteButton } from "@/components/form-helpers";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { cropLabel } from "@/lib/crops";
import { parseDateRange } from "@/lib/date-range";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { toNumber } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { expenseDescriptionSuggestions } from "@/lib/suggestions";
import { deleteExpense } from "./actions";
import { ExpenseForm } from "./expense-form";

export async function generateMetadata() {
  return { title: (await getT()).expenses.shortTitle };
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; category?: string }>;
}) {
  const params = await searchParams;
  const range = parseDateRange(params);
  const t = await getT();
  const c = t.expenses;
  const { currency: formatCurrency, date: formatDate } = t.fmt;
  const category = EXPENSE_CATEGORIES.some((c) => c.value === params.category)
    ? (params.category as ExpenseCategory)
    : undefined;

  const [expenses, crops, descriptions] = await Promise.all([
    prisma.expense.findMany({
      where: { date: { gte: range.from, lte: range.to }, category },
      orderBy: { date: "desc" },
      include: {
        crop: { select: { id: true, name: true, variety: true, bedLocation: true } },
        fertilizerPurchase: { select: { id: true, fertilizerId: true } },
      },
    }),
    prisma.crop.findMany({ orderBy: [{ status: "asc" }, { name: "asc" }] }),
    expenseDescriptionSuggestions(),
  ]);

  const total = expenses.reduce((sum, e) => sum + toNumber(e.amount), 0);
  const byCategory = EXPENSE_CATEGORIES.map((cat) => ({
    value: cat.value,
    label: t.common.expenseCategory[cat.value].label,
    total: expenses.filter((e) => e.category === cat.value).reduce((sum, e) => sum + toNumber(e.amount), 0),
  }));

  return (
    <>
      <PageHeader title={c.title} description={c.description} />

      <DateRangeFilter
        from={range.fromInput}
        to={range.toInput}
        select={{
          name: "category",
          label: c.category,
          value: category,
          options: EXPENSE_CATEGORIES.map((cat) => ({ value: cat.value, label: t.common.expenseCategory[cat.value].label })),
        }}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={c.stats.total} value={formatCurrency(total)} hint={c.stats.records(expenses.length)} icon={Receipt} tone="red" />
        {byCategory
          .filter((cat) => cat.total > 0)
          .sort((a, b) => b.total - a.total)
          .slice(0, 3)
          .map((cat) => (
            <StatCard
              key={cat.value}
              label={cat.label}
              value={formatCurrency(cat.total)}
              tone="gray"
              href={`/expenses?${new URLSearchParams({ from: range.fromInput, to: range.toInput, category: cat.value })}#expense-list`}
              active={category === cat.value}
            />
          ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card id="expense-list" className="scroll-mt-24 xl:col-span-2">
          <CardHeader>
            <CardTitle>{c.listTitle}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{c.cols.date}</TH>
                <TH>{c.cols.category}</TH>
                <TH>{c.cols.description}</TH>
                <TH>{c.cols.crop}</TH>
                <TH className="text-right">{c.cols.amount}</TH>
                <TH />
              </tr>
            </THead>
            <TBody>
              {expenses.length === 0 && <EmptyRow colSpan={6} message={c.empty} />}
              {expenses.map((e) => (
                <TR key={e.id}>
                  <TD>{formatDate(e.date)}</TD>
                  <TD>
                    <Badge>{t.common.expenseCategory[e.category].label}</Badge>
                  </TD>
                  <TD className="max-w-xs truncate whitespace-normal">{e.description}</TD>
                  <TD>
                    {e.crop ? (
                      <Link href={`/crops/${e.crop.id}`} className="text-green-700 hover:underline">
                        {cropLabel(e.crop, t.locale)}
                      </Link>
                    ) : (
                      <span className="text-gray-400">{c.general}</span>
                    )}
                  </TD>
                  <TD className="text-right font-medium">{formatCurrency(e.amount)}</TD>
                  <TD>
                    {e.fertilizerPurchase ? (
                      <Link
                        href={`/fertilizers/${e.fertilizerPurchase.fertilizerId}`}
                        className="text-xs text-gray-500 hover:underline"
                        title={c.purchaseTitle}
                      >
                        {c.purchase}
                      </Link>
                    ) : (
                      <DeleteButton action={deleteExpense} pin="expense" id={e.id} confirmText={c.deleteConfirm} />
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{c.recordTitle}</CardTitle>
            </CardHeader>
            <CardContent>
              <ExpenseForm
                crops={crops.map((crop) => ({ id: crop.id, label: cropLabel(crop, t.locale) }))}
                descriptions={descriptions}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{c.byCategory}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-gray-100 text-sm">
                {byCategory.map((cat) => (
                  <li key={cat.value} className="flex justify-between py-2">
                    <span className="text-gray-600">{cat.label}</span>
                    <span className="font-medium">{formatCurrency(cat.total)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
