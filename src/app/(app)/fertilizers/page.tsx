import Link from "next/link";
import { AlertTriangle, FlaskConical, PackageX } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { CropCell } from "@/components/crop-avatar";
import { StatCard } from "@/components/stat-card";
import { StockBadge } from "@/components/stock-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getStockStatus, matchesStockFilter, parseStockFilter, stockRowClass } from "@/lib/stock";
import { ActiveFilter } from "@/components/active-filter";
import { getT } from "@/i18n/server";
import { fertilizerFormSuggestions } from "@/lib/suggestions";
import { FertilizerForm } from "./fertilizer-forms";

export async function generateMetadata() {
  return { title: (await getT()).fertilizers.shortTitle };
}

export default async function FertilizersPage({ searchParams }: { searchParams: Promise<{ stock?: string }> }) {
  const stock = parseStockFilter((await searchParams).stock);
  const t = await getT();
  const c = t.fertilizers;
  const { date: formatDate, number: formatNumber } = t.fmt;
  const [fertilizers, recentUsage, suggestions] = await Promise.all([
    prisma.fertilizer.findMany({ orderBy: { name: "asc" } }),
    prisma.fertilizerUsage.findMany({
      take: 10,
      orderBy: { date: "desc" },
      include: { fertilizer: true, crop: { select: { id: true, name: true, bedLocation: true } } },
    }),
    fertilizerFormSuggestions(),
  ]);

  const low = fertilizers.filter((f) => getStockStatus(f.currentStock, f.reorderLevel) === "LOW");
  const out = fertilizers.filter((f) => getStockStatus(f.currentStock, f.reorderLevel) === "OUT");
  const shown = fertilizers.filter((f) => matchesStockFilter(getStockStatus(f.currentStock, f.reorderLevel), stock));

  return (
    <>
      <PageHeader
        title={c.title}
        description={c.description}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label={c.stats.types} value={fertilizers.length} icon={FlaskConical} href="/fertilizers#fertilizer-list" active={!stock} />
        <StatCard
          label={c.stats.low}
          value={low.length}
          icon={AlertTriangle}
          tone="amber"
          hint={c.stats.lowHint}
          href="/fertilizers?stock=low#fertilizer-list"
          active={stock === "low"}
        />
        <StatCard label={c.stats.out} value={out.length} icon={PackageX} tone="red" href="/fertilizers?stock=out#fertilizer-list" active={stock === "out"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div id="fertilizer-list" className="scroll-mt-24 space-y-6 xl:col-span-2">
          {stock && <ActiveFilter label={t.filter.stock[stock]} clearHref="/fertilizers#fertilizer-list" />}
          <Card>
            <CardHeader>
              <CardTitle>{c.stockTitle}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.fertilizer}</TH>
                  <TH>{c.cols.type}</TH>
                  <TH className="text-right">{c.cols.inStock}</TH>
                  <TH className="text-right">{c.cols.reorderLevel}</TH>
                  <TH>{c.cols.status}</TH>
                  <TH>{c.cols.supplier}</TH>
                </tr>
              </THead>
              <TBody>
                {shown.length === 0 && <EmptyRow colSpan={6} message={stock ? undefined : c.empty} />}
                {shown.map((f) => (
                  <TR key={f.id} className={stockRowClass(getStockStatus(f.currentStock, f.reorderLevel))}>
                    <TD>
                      <Link href={`/fertilizers/${f.id}`} className="font-medium text-green-700 hover:underline">
                        {f.name}
                      </Link>
                    </TD>
                    <TD>{t.common.fertilizerType[f.type]}</TD>
                    <TD className="text-right">
                      {formatNumber(f.currentStock)} {f.unit}
                    </TD>
                    <TD className="text-right">
                      {formatNumber(f.reorderLevel)} {f.unit}
                    </TD>
                    <TD>
                      <StockBadge quantity={f.currentStock} reorderLevel={f.reorderLevel} />
                    </TD>
                    <TD>{f.supplier ?? "-"}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{c.recentUsage}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.date}</TH>
                  <TH>{c.cols.fertilizer}</TH>
                  <TH>{c.cols.crop}</TH>
                  <TH className="text-right">{c.cols.quantity}</TH>
                </tr>
              </THead>
              <TBody>
                {recentUsage.length === 0 && <EmptyRow colSpan={4} />}
                {recentUsage.map((u) => (
                  <TR key={u.id}>
                    <TD>{formatDate(u.date)}</TD>
                    <TD>{u.fertilizer.name}</TD>
                    <TD>
                      <CropCell id={u.crop.id} name={u.crop.name} sub={u.crop.bedLocation} />
                    </TD>
                    <TD className="text-right">
                      {formatNumber(u.quantity)} {u.fertilizer.unit}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{c.addTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <FertilizerForm suggestions={suggestions} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
