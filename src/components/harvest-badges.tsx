import { Badge } from "@/components/ui/badge";
import { getQuantity, getTiming, quantityBadge, timingBadge, type HarvestLike } from "@/lib/harvest";
import { getT } from "@/i18n/server";

export async function HarvestTimingBadge({ harvest }: { harvest: HarvestLike }) {
  const t = await getT();
  const { status, days } = getTiming(harvest);
  return <Badge variant={timingBadge[status].variant}>{t.common.harvestTiming[status](days)}</Badge>;
}

export async function HarvestQuantityBadge({ harvest }: { harvest: HarvestLike }) {
  const t = await getT();
  const q = getQuantity(harvest);
  if (!q) return <span className="text-gray-400">-</span>;
  const sign = q.variancePct > 0 ? "+" : "";
  return (
    <Badge variant={quantityBadge[q.status].variant} title={t.common.harvestLegend.vsExpected(`${sign}${q.variancePct.toFixed(1)}`)}>
      {t.common.harvestQuantity[q.status]} ({sign}
      {q.variancePct.toFixed(0)}%)
    </Badge>
  );
}

export async function HarvestLegend() {
  const t = await getT();
  return (
    <div className="flex flex-wrap gap-4 text-xs text-gray-600">
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-sm bg-red-100 ring-1 ring-red-200" /> {t.common.harvestLegend.attention}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-sm bg-amber-100 ring-1 ring-amber-200" /> {t.common.harvestLegend.dueSoon}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-sm bg-sky-100 ring-1 ring-sky-200" /> {t.common.harvestLegend.above}
      </span>
    </div>
  );
}
