import Link from "next/link";
import { AlertTriangle, Boxes, PackageX } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StockBadge } from "@/components/stock-badge";
import { DeleteButton } from "@/components/form-helpers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getStockStatus, matchesStockFilter, parseStockFilter, stockRowClass } from "@/lib/stock";
import { ActiveFilter } from "@/components/active-filter";
import { getT } from "@/i18n/server";
import { inventoryFormSuggestions } from "@/lib/suggestions";
import { deleteItem } from "./actions";
import { ItemForm, MovementForm } from "./inventory-forms";

export async function generateMetadata() {
  return { title: (await getT()).inventory.shortTitle };
}

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ stock?: string }> }) {
  const stock = parseStockFilter((await searchParams).stock);
  const t = await getT();
  const c = t.inventory;
  const { date: formatDate, number: formatNumber } = t.fmt;
  const [items, fertilizers, movements, suggestions] = await Promise.all([
    prisma.inventoryItem.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
    prisma.fertilizer.findMany({ orderBy: { name: "asc" } }),
    prisma.inventoryMovement.findMany({ take: 10, orderBy: { date: "desc" }, include: { item: true } }),
    inventoryFormSuggestions(),
  ]);

  const all = [
    ...items.map((i) => getStockStatus(i.quantity, i.reorderLevel)),
    ...fertilizers.map((f) => getStockStatus(f.currentStock, f.reorderLevel)),
  ];
  // A stat card can narrow both lists to low or finished stock.
  const shownItems = items.filter((i) => matchesStockFilter(getStockStatus(i.quantity, i.reorderLevel), stock));
  const shownFertilizers = fertilizers.filter((f) => matchesStockFilter(getStockStatus(f.currentStock, f.reorderLevel), stock));

  return (
    <>
      <PageHeader
        title={c.title}
        description={c.description}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label={c.stats.items} value={items.length + fertilizers.length} icon={Boxes} href="/inventory#stock-list" active={!stock} />
        <StatCard
          label={c.stats.low}
          value={all.filter((s) => s === "LOW").length}
          icon={AlertTriangle}
          tone="amber"
          href="/inventory?stock=low#stock-list"
          active={stock === "low"}
        />
        <StatCard
          label={c.stats.out}
          value={all.filter((s) => s === "OUT").length}
          icon={PackageX}
          tone="red"
          href="/inventory?stock=out#stock-list"
          active={stock === "out"}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div id="stock-list" className="scroll-mt-24 space-y-6 xl:col-span-2">
          {stock && <ActiveFilter label={t.filter.stock[stock]} clearHref="/inventory#stock-list" />}
          <Card>
            <CardHeader>
              <CardTitle>{c.itemsTitle}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.item}</TH>
                  <TH>{c.cols.category}</TH>
                  <TH className="text-right">{c.cols.quantity}</TH>
                  <TH className="text-right">{c.cols.reorderLevel}</TH>
                  <TH>{c.cols.status}</TH>
                  <TH />
                </tr>
              </THead>
              <TBody>
                {shownItems.length === 0 && <EmptyRow colSpan={6} />}
                {shownItems.map((i) => (
                  <TR key={i.id} className={stockRowClass(getStockStatus(i.quantity, i.reorderLevel))}>
                    <TD className="font-medium">{i.name}</TD>
                    <TD>{t.common.inventoryCategory[i.category]}</TD>
                    <TD className="text-right">
                      {formatNumber(i.quantity)} {i.unit}
                    </TD>
                    <TD className="text-right">
                      {formatNumber(i.reorderLevel)} {i.unit}
                    </TD>
                    <TD>
                      <StockBadge quantity={i.quantity} reorderLevel={i.reorderLevel} />
                    </TD>
                    <TD>
                      <DeleteButton action={deleteItem} pin="inventoryItem" id={i.id} confirmText={c.deleteConfirm(i.name)} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{c.fertilizersTitle}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.fertilizer}</TH>
                  <TH className="text-right">{c.cols.inStock}</TH>
                  <TH className="text-right">{c.cols.reorderLevel}</TH>
                  <TH>{c.cols.status}</TH>
                </tr>
              </THead>
              <TBody>
                {shownFertilizers.length === 0 && <EmptyRow colSpan={4} />}
                {shownFertilizers.map((f) => (
                  <TR key={f.id} className={stockRowClass(getStockStatus(f.currentStock, f.reorderLevel))}>
                    <TD>
                      <Link href={`/fertilizers/${f.id}`} className="font-medium text-green-700 hover:underline">
                        {f.name}
                      </Link>
                    </TD>
                    <TD className="text-right">
                      {formatNumber(f.currentStock)} {f.unit}
                    </TD>
                    <TD className="text-right">
                      {formatNumber(f.reorderLevel)} {f.unit}
                    </TD>
                    <TD>
                      <StockBadge quantity={f.currentStock} reorderLevel={f.reorderLevel} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{c.movementsTitle}</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <tr>
                  <TH>{c.cols.date}</TH>
                  <TH>{c.cols.item}</TH>
                  <TH>{c.cols.movement}</TH>
                  <TH className="text-right">{c.cols.quantity}</TH>
                  <TH>{c.cols.note}</TH>
                </tr>
              </THead>
              <TBody>
                {movements.length === 0 && <EmptyRow colSpan={5} />}
                {movements.map((m) => (
                  <TR key={m.id}>
                    <TD>{formatDate(m.date)}</TD>
                    <TD>{m.item.name}</TD>
                    <TD className={m.type === "IN" ? "text-green-700" : "text-red-600"}>
                      {t.common.movementType[m.type]}
                    </TD>
                    <TD className="text-right">
                      {formatNumber(m.quantity)} {m.item.unit}
                    </TD>
                    <TD>{m.note ?? "-"}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{c.movementTitle}</CardTitle>
            </CardHeader>
            <CardContent>
              <MovementForm items={items.map((i) => ({ id: i.id, label: `${i.name} (${i.unit})` }))} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{c.addTitle}</CardTitle>
            </CardHeader>
            <CardContent>
              <ItemForm suggestions={suggestions} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
