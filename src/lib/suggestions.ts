import { prisma } from "@/lib/prisma";
import { VEGETABLES } from "@/lib/vegetables";
import { hasSinhala, toSinglish } from "@/lib/singlish";
import type { Suggestion } from "@/components/suggest-input";

/** Turns saved values into suggestions (Sinhala values can also be found with English letters). */
function fromValues(values: (string | null | undefined)[]): Suggestion[] {
  const seen = new Map<string, Suggestion>();
  for (const raw of values) {
    const value = raw?.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.set(value.toLowerCase(), { value, keys: hasSinhala(value) ? [toSinglish(value)] : undefined });
  }
  return [...seen.values()];
}

function merge(...lists: Suggestion[][]): Suggestion[] {
  const out = new Map<string, Suggestion>();
  for (const list of lists) for (const s of list) if (!out.has(s.value.toLowerCase())) out.set(s.value.toLowerCase(), s);
  return [...out.values()];
}

/** Catalogue vegetables: found by English, Sinhala or Singlish name. */
export const vegetableSuggestions: Suggestion[] = VEGETABLES.map((v) => ({
  value: v.name,
  en: `${v.name}`,
  si: v.si,
  keys: [v.localName ?? "", v.scientificName],
}));

/** Common fertilizers in Sri Lankan vegetable growing. */
const COMMON_FERTILIZERS: Suggestion[] = [
  { value: "Compost", si: "කොම්පෝස්ට්", keys: ["kompost"] },
  { value: "Cow dung", si: "ගොම පොහොර", keys: ["goma pohora", "goma"] },
  { value: "Poultry manure", si: "කුකුළු පොහොර", keys: ["kukulu pohora"] },
  { value: "Urea", si: "යූරියා", keys: ["yuriya"] },
  { value: "TSP", si: "ටී.එස්.පී.", keys: ["triple super phosphate"] },
  { value: "MOP", si: "එම්.ඕ.පී.", keys: ["muriate of potash", "potash"] },
  { value: "NPK", si: "එන්.පී.කේ.", keys: ["npk mixture"] },
  { value: "Liquid fertilizer", si: "දියර පොහොර", keys: ["diyara pohora"] },
  { value: "Albert's solution", si: "ඇල්බට් ද්‍රාවණය", keys: ["albert"] },
];

const COMMON_UNITS: Suggestion[] = [
  { value: "kg", si: "කිලෝග්‍රෑම් (kg)" },
  { value: "g", si: "ග්‍රෑම් (g)" },
  { value: "L", si: "ලීටර් (L)", keys: ["litre", "liter", "leetar"] },
  { value: "ml", si: "මිලිලීටර් (ml)" },
  { value: "bags", si: "මලු", keys: ["malu", "bag"] },
  { value: "packets", si: "පැකට්", keys: ["paket", "packet"] },
  { value: "pcs", si: "කෑලි", keys: ["kaeli", "pieces"] },
];

export async function cropFormSuggestions() {
  const crops = await prisma.crop.findMany({ select: { name: true, variety: true, bedLocation: true } });
  return {
    vegetables: merge(vegetableSuggestions, fromValues(crops.map((c) => c.name))),
    varieties: fromValues(crops.map((c) => c.variety)),
    beds: fromValues(crops.map((c) => c.bedLocation)),
  };
}

export async function fertilizerFormSuggestions() {
  const rows = await prisma.fertilizer.findMany({ select: { name: true, supplier: true, unit: true } });
  return {
    names: merge(fromValues(rows.map((r) => r.name)), COMMON_FERTILIZERS),
    suppliers: fromValues(rows.map((r) => r.supplier)),
    units: merge(COMMON_UNITS, fromValues(rows.map((r) => r.unit))),
  };
}

export async function inventoryFormSuggestions() {
  const rows = await prisma.inventoryItem.findMany({ select: { name: true, unit: true } });
  const seeds: Suggestion[] = VEGETABLES.map((v) => ({
    value: `${v.name} seeds`,
    si: `${v.si} බීජ`,
    keys: [`${v.localName ?? v.name} bija`],
  }));
  return {
    names: merge(fromValues(rows.map((r) => r.name)), seeds),
    units: merge(COMMON_UNITS, fromValues(rows.map((r) => r.unit))),
  };
}

export async function customerNameSuggestions() {
  const rows = await prisma.sale.findMany({
    where: { customerName: { not: null } },
    select: { customerName: true },
    distinct: ["customerName"],
    take: 300,
  });
  return fromValues(rows.map((r) => r.customerName));
}

export async function expenseDescriptionSuggestions() {
  const rows = await prisma.expense.findMany({
    select: { description: true },
    distinct: ["description"],
    orderBy: { date: "desc" },
    take: 300,
  });
  return fromValues(rows.map((r) => r.description));
}
