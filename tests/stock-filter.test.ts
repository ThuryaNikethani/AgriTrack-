import { describe, expect, it } from "vitest";
import { matchesStockFilter, parseStockFilter } from "@/lib/stock";

describe("stock filter from stat cards", () => {
  it("reads only known values", () => {
    expect(parseStockFilter("low")).toBe("low");
    expect(parseStockFilter("reorder")).toBe("reorder");
    expect(parseStockFilter("everything")).toBeUndefined();
    expect(parseStockFilter(undefined)).toBeUndefined();
  });

  it("keeps the right rows", () => {
    expect(["OK", "LOW", "OUT"].filter((s) => matchesStockFilter(s as "OK", undefined))).toEqual(["OK", "LOW", "OUT"]);
    expect(["OK", "LOW", "OUT"].filter((s) => matchesStockFilter(s as "OK", "low"))).toEqual(["LOW"]);
    expect(["OK", "LOW", "OUT"].filter((s) => matchesStockFilter(s as "OK", "out"))).toEqual(["OUT"]);
    expect(["OK", "LOW", "OUT"].filter((s) => matchesStockFilter(s as "OK", "reorder"))).toEqual(["LOW", "OUT"]);
  });
});
