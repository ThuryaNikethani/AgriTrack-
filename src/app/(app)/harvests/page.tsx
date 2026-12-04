import Link from "next/link";
import { AlertTriangle, CalendarClock, ClipboardCheck, Plus, TrendingDown } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { FilterTabs } from "@/components/filter-tabs";
import { CropCell } from "@/components/crop-avatar";
import { StatCard } from "@/components/stat-card";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { DeleteButton } from "@/components/form-helpers";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { HarvestLegend, HarvestQuantityBadge, HarvestTimingBadge } from "@/components/harvest-badges";
import { HarvestPhotoBadge } from "@/components/harvest-photos";
import { HARVEST_RULES, getQuantity, getTiming, harvestRowClass, isCompleted, needsAttention } from "@/lib/harvest";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
import { deleteHarvest } from "./actions";

export async function generateMetadata() {
  return { title: (await getT()).harvests.shortTitle };
}

const FILTERS = ["all", "pending", "overdue", "completed", "issues"] as const;
type Filter = (typeof FILTERS)[number];

export default async function HarvestsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter: rawFilter } = await searchParams;
  const filter: Filter = (FILTERS as readonly string[]).includes(rawFilter ?? "") ? (rawFilter as Filter) : "all";
  const t = await getT();
  const c = t.harvests;
  const { date: formatDate, kg: formatKg } = t.fmt;

  const harvests = await prisma.harvest.findMany({
    orderBy: [{ scheduledDate: "desc" }],
    include: {
      crop: { select: { id: true, name: true, variety: true, bedLocation: true } },
      photos: { select: { id: true }, orderBy: { createdAt: "asc" } },
    },
  });

  const overdue = harvests.filter((h) => getTiming(h).status === "OVERDUE");
  const dueSoon = harvests.filter((h) => getTiming(h).status === "DUE_SOON");
  const late = harvests.filter((h) => getTiming(h).status === "LATE");
  const below = harvests.filter((h) => getQuantity(h)?.status === "BELOW");

  const matches = (h: (typeof harvests)[number], f: Filter) => {
    switch (f) {
      case "pending":
        return !isCompleted(h);
      case "overdue":
        return getTiming(h).status === "OVERDUE";
      case "completed":
        return isCompleted(h);
      case "issues":
        return needsAttention(h);
      default:
        return true;
    }
  };
  const visible = harvests.filter((h) => matches(h, filter));
  const counts = Object.fromEntries(
    FILTERS.map((f) => [f, harvests.filter((h) => matches(h, f)).length]),
  ) as Record<Filter, number>;

  return (
    <>
      <PageHeader
        title={c.title}
        description={c.description}
        actions={
          <Link href="/harvests/new" className={buttonVariants({ variant: "gold" })}>
            <Plus /> {c.schedule}
          </Link>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={c.stats.overdue}
          value={overdue.length}
          icon={AlertTriangle}
          tone="red"
          hint={c.stats.overdueHint}
          href="/harvests?filter=overdue#harvest-list"
          active={filter === "overdue"}
        />
        <StatCard
          label={c.stats.dueSoon(HARVEST_RULES.dueSoonDays)}
          value={dueSoon.length}
          icon={CalendarClock}
          tone="amber"
          href="/harvests?filter=pending#harvest-list"
        />
        <StatCard label={c.stats.late} value={late.length} icon={ClipboardCheck} tone="red" href="/harvests?filter=issues#harvest-list" />
        <StatCard
          label={c.stats.below}
          value={below.length}
          icon={TrendingDown}
          tone="red"
          hint={c.stats.belowHint}
          href="/harvests?filter=issues#harvest-list"
        />
      </div>

      <div id="harvest-list" className="mb-6 flex scroll-mt-24 flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          tabs={FILTERS.map((f) => ({
            href: f === "all" ? "/harvests" : `/harvests?filter=${f}`,
            label: c.filters[f],
            active: filter === f,
            count: counts[f],
          }))}
        />
        <HarvestLegend />
      </div>

      <Card>
        <Table>
          <THead>
            <tr>
              <TH>{c.cols.crop}</TH>
              <TH>{c.cols.scheduled}</TH>
              <TH>{c.cols.expected}</TH>
              <TH>{c.cols.harvestedOn}</TH>
              <TH>{c.cols.actual}</TH>
              <TH>{c.cols.timing}</TH>
              <TH>{c.cols.quantity}</TH>
              <TH>{t.harvests.photos.label}</TH>
              <TH className="text-right">{c.cols.actions}</TH>
            </tr>
          </THead>
          <TBody>
            {visible.length === 0 && <EmptyRow colSpan={9} message={c.empty} />}
            {visible.map((h) => (
              <TR key={h.id} className={cn(harvestRowClass(h))}>
                <TD>
                  <CropCell id={h.crop.id} name={h.crop.name} sub={h.crop.bedLocation} />
                </TD>
                <TD>{formatDate(h.scheduledDate)}</TD>
                <TD>{formatKg(h.expectedQuantityKg)}</TD>
                <TD>{formatDate(h.actualDate)}</TD>
                <TD>{h.actualQuantityKg != null ? formatKg(h.actualQuantityKg) : "-"}</TD>
                <TD>
                  <HarvestTimingBadge harvest={h} />
                </TD>
                <TD>
                  <HarvestQuantityBadge harvest={h} />
                </TD>
                <TD>
                  <HarvestPhotoBadge harvestId={h.id} photos={h.photos} />
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-1">
                    <Link
                      href={`/harvests/${h.id}/record`}
                      className={buttonVariants({ variant: isCompleted(h) ? "ghost" : "secondary", size: "sm" })}
                    >
                      {isCompleted(h) ? t.common.actions.edit : t.common.actions.record}
                    </Link>
                    <DeleteButton action={deleteHarvest} pin="harvest" id={h.id} confirmText={c.deleteConfirm} />
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
