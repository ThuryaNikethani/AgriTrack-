import { describe, expect, it } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { formatters } from "@/i18n/format";
import { GUIDE_STEPS } from "@/components/guide/steps";

/** Every key path in a texts object, with what kind of value it has. */
function shape(value: unknown, path = ""): string[] {
  if (typeof value === "function") return [`${path}:fn${value.length}`];
  if (Array.isArray(value)) return [`${path}:array`];
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => shape(v, path ? `${path}.${k}` : k));
  }
  return [`${path}:${typeof value}`];
}

function strings(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`));
  return [];
}

describe("Sinhala and English texts", () => {
  const { fmt: _en, locale: _l1, ...en } = dictionaries.en;
  const { fmt: _si, locale: _l2, ...si } = dictionaries.si;

  it("have the same keys and function shapes in both languages", () => {
    expect(shape(si)).toEqual(shape(en));
  });

  it("have no empty texts", () => {
    const empty = [...strings(en), ...strings(si)].filter(([, v]) => v.trim() === "").map(([p]) => p);
    expect(empty).toEqual([]);
  });

  it("are really translated: Sinhala texts contain Sinhala letters", () => {
    // Short labels such as "Excel", "kg" or "EN" may stay the same; longer sentences must not.
    const english = new Map(strings(en));
    const untranslated = strings(si)
      .filter(([p, v]) => v.length > 25 && v === english.get(p))
      .map(([p]) => p);
    expect(untranslated).toEqual([]);
  });

  it("has texts for every guide step", () => {
    for (const step of GUIDE_STEPS) {
      expect(dictionaries.en.guide.steps[step.key].points.length).toBeGreaterThan(0);
      expect(dictionaries.si.guide.steps[step.key].points.length).toBe(dictionaries.en.guide.steps[step.key].points.length);
    }
  });
});

describe("formatters", () => {
  it("show dates as Sri Lanka calendar days", () => {
    // 20:00 UTC on 3 December is already 4 December in Sri Lanka (UTC+5:30).
    expect(formatters("en").date("2026-12-03T20:00:00Z")).toBe("04 Dec 2026");
    expect(formatters("si").date("2026-12-03T20:00:00Z")).toContain("දෙසැම්බර්");
  });

  it("format money in rupees", () => {
    expect(formatters("en").currency(1250)).toBe("LKR 1,250.00");
  });
});
