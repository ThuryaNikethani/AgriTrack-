import { describe, expect, it } from "vitest";
import { expectedKgPerHarvest, getQuantity, getTiming, needsAttention, plannedHarvestCount } from "@/lib/harvest";
import { getStockStatus } from "@/lib/stock";
import { toDateInput } from "@/lib/utils";

const day = (s: string) => new Date(`${s}T06:30:00Z`); // noon in Sri Lanka

describe("harvest timing", () => {
  const planned = { scheduledDate: day("2026-12-10"), expectedQuantityKg: 10, actualDate: null, actualQuantityKg: null };

  it("is upcoming, due soon or overdue before it is picked", () => {
    expect(getTiming(planned, day("2026-12-01"))).toEqual({ status: "UPCOMING", days: 9 });
    expect(getTiming(planned, day("2026-12-08"))).toEqual({ status: "DUE_SOON", days: 2 });
    expect(getTiming(planned, day("2026-12-10"))).toEqual({ status: "DUE_SOON", days: 0 });
    expect(getTiming(planned, day("2026-12-12"))).toEqual({ status: "OVERDUE", days: 2 });
  });

  it("is early, on time or late once it is picked", () => {
    expect(getTiming({ ...planned, actualDate: day("2026-12-08"), actualQuantityKg: 10 }).status).toBe("EARLY");
    expect(getTiming({ ...planned, actualDate: day("2026-12-10"), actualQuantityKg: 10 }).status).toBe("ON_TIME");
    expect(getTiming({ ...planned, actualDate: day("2026-12-13"), actualQuantityKg: 10 })).toEqual({ status: "LATE", days: 3 });
  });

  it("compares the picked kg with the expected kg (±10%)", () => {
    expect(getQuantity(planned)).toBeNull();
    expect(getQuantity({ ...planned, actualQuantityKg: 8 })?.status).toBe("BELOW");
    expect(getQuantity({ ...planned, actualQuantityKg: 9.5 })?.status).toBe("ON_TARGET");
    expect(getQuantity({ ...planned, actualQuantityKg: 12 })?.status).toBe("ABOVE");
  });

  it("needs attention when late or below target", () => {
    expect(needsAttention({ ...planned, actualDate: day("2026-12-10"), actualQuantityKg: 5 })).toBe(true);
    expect(needsAttention({ ...planned, actualDate: day("2026-12-10"), actualQuantityKg: 10 })).toBe(false);
  });
});

describe("repeated harvests", () => {
  it("counts the harvests in a season and shares the yield", () => {
    const plan = {
      expectedHarvestDate: day("2026-12-01"),
      expectedYieldKg: 50,
      harvestIntervalDays: 7,
      seasonEndDate: day("2026-12-29"),
    };
    expect(plannedHarvestCount(plan)).toBe(5); // 1, 8, 15, 22, 29 Dec
    expect(expectedKgPerHarvest(plan)).toBe(10);
  });

  it("is one harvest for a single-harvest crop", () => {
    const plan = { expectedHarvestDate: day("2026-12-01"), expectedYieldKg: 30, harvestIntervalDays: null, seasonEndDate: null };
    expect(plannedHarvestCount(plan)).toBe(1);
    expect(expectedKgPerHarvest(plan)).toBe(30);
  });
});

describe("stock status", () => {
  it("is out, low or ok against the reorder level", () => {
    expect(getStockStatus(0, 5)).toBe("OUT");
    expect(getStockStatus(5, 5)).toBe("LOW");
    expect(getStockStatus(6, 5)).toBe("OK");
  });
});

describe("date inputs", () => {
  it("use the Sri Lanka day", () => {
    expect(toDateInput(new Date("2026-12-03T20:00:00Z"))).toBe("2026-12-04");
    expect(toDateInput(null)).toBe("");
  });
});
