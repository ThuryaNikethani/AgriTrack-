import type { CropStatus } from "@prisma/client";
import type { BadgeVariant } from "@/components/ui/badge";
import { cropName } from "@/lib/vegetables";

export const cropStatusVariant: Record<CropStatus, BadgeVariant> = {
  GROWING: "info",
  HARVESTING: "success",
  COMPLETED: "default",
  FAILED: "danger",
};

/** "Tomato (variety) - Bed A", with the vegetable name in the chosen language. */
export function cropLabel(
  crop: { name: string; variety?: string | null; bedLocation?: string | null },
  locale: "en" | "si" = "en",
) {
  const parts = [cropName(crop.name, locale)];
  if (crop.variety) parts[0] += ` (${crop.variety})`;
  if (crop.bedLocation) parts.push(crop.bedLocation);
  return parts.join(" - ");
}
