import { Badge } from "@/components/ui/badge";
import { getStockStatus, stockBadge } from "@/lib/stock";
import { getT } from "@/i18n/server";

export async function StockBadge({ quantity, reorderLevel }: { quantity: number; reorderLevel: number }) {
  const t = await getT();
  const status = getStockStatus(quantity, reorderLevel);
  return <Badge variant={stockBadge[status].variant}>{t.common.stockStatus[status]}</Badge>;
}
