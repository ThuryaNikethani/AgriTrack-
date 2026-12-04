import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

// No real database or sign-in in tests.
const auditCreate = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { auditLog: { create: (...a: unknown[]) => auditCreate(...a) } } }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", name: "Tester", email: "t@example.com" } }) }));

const { saleBalance } = await import("@/lib/customers");
const { audit, diff, snapshot } = await import("@/lib/audit");
const { decodeRow, encodeRow, insertOrder, models, assertBackup } = await import("@/lib/backup-format");

describe("sale balance", () => {
  it("is unpaid, partly paid or paid", () => {
    expect(saleBalance({ totalAmount: new Prisma.Decimal(1200), payments: [] })).toEqual({ total: 1200, paid: 0, balance: 1200, status: "UNPAID" });
    expect(saleBalance({ totalAmount: "1200", payments: [{ amount: "500" }] })).toMatchObject({ paid: 500, balance: 700, status: "PARTLY_PAID" });
    expect(saleBalance({ totalAmount: 1200, payments: [{ amount: 700 }, { amount: 500 }] })).toMatchObject({ balance: 0, status: "PAID" });
  });

  it("does not go below zero and rounds to cents", () => {
    expect(saleBalance({ totalAmount: 100, payments: [{ amount: 33.335 }, { amount: 66.67 }] }).balance).toBe(0);
  });
});

describe("activity log", () => {
  beforeEach(() => auditCreate.mockReset());

  it("keeps plain values and hides ids, timestamps and secrets", () => {
    const s = snapshot({
      id: "x",
      cropId: "c",
      name: "Tomato",
      amount: new Prisma.Decimal("12.50"),
      date: new Date("2026-12-04T06:30:00Z"),
      passwordHash: "secret",
      updatedAt: new Date(),
      crop: { name: "relation" },
    });
    expect(s).toEqual({ name: "Tomato", amount: 12.5, date: "2026-12-04T06:30:00.000Z" });
  });

  it("lists only the fields that changed", () => {
    const before = { quantityKg: 4, unitPrice: new Prisma.Decimal(300), notes: null, saleDate: new Date("2026-12-04T01:00:00Z") };
    const after = { quantityKg: 5, unitPrice: new Prisma.Decimal(300), notes: "late", saleDate: new Date("2026-12-04T08:00:00Z") };
    // Same Sri Lanka day at a different time is not a change.
    expect(diff(before, after)).toEqual({ quantityKg: { from: 4, to: 5 }, notes: { from: null, to: "late" } });
  });

  it("saves who made the change", async () => {
    await audit({ action: "UPDATE", entity: "sale", entityId: "s1", label: "Tomato · Villa · 5 kg", before: { quantityKg: 4 }, after: { quantityKg: 5 } });
    expect(auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "u1", userName: "Tester", action: "UPDATE", entity: "sale", changes: { quantityKg: { from: 4, to: 5 } } }),
    });
  });

  it("saves nothing when an update changed nothing", async () => {
    await audit({ action: "UPDATE", entity: "crop", label: "Tomato", before: { name: "Tomato" }, after: { name: "Tomato" } });
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it("never stops the change if the log cannot be saved", async () => {
    auditCreate.mockRejectedValueOnce(new Error("db down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(audit({ action: "CREATE", entity: "crop", label: "Tomato", after: { name: "Tomato" } })).resolves.toBeUndefined();
    err.mockRestore();
  });
});

describe("backup file format", () => {
  const order = insertOrder();
  const before = (a: string, b: string) => expect(order.indexOf(a)).toBeLessThan(order.indexOf(b));

  it("includes every table", () => {
    expect(new Set(order)).toEqual(new Set(models().map((m) => m.name)));
  });

  it("restores tables after the tables they point to", () => {
    before("Batch", "Crop");
    before("Crop", "Harvest");
    before("Harvest", "Sale");
    before("Customer", "Sale");
    before("Sale", "Payment");
    before("Expense", "FertilizerPurchase");
    before("User", "PushSubscription");
  });

  it("keeps money, dates, files and empty JSON exactly through a round trip", () => {
    const payment = models().find((m) => m.name === "Payment")!;
    const row = { id: "p1", saleId: "s1", date: new Date("2026-12-04T06:30:00Z"), amount: new Prisma.Decimal("1250.50"), method: "CASH", note: null, createdAt: new Date("2026-12-04T06:31:00Z") };
    const encoded = JSON.parse(JSON.stringify(encodeRow(payment, row)));
    expect(encoded.amount).toBe("1250.5");
    const decoded = decodeRow(payment, encoded);
    expect((decoded.amount as Prisma.Decimal).toString()).toBe("1250.5");
    expect((decoded.date as Date).toISOString()).toBe("2026-12-04T06:30:00.000Z");
    expect(decoded.note).toBeNull();

    const photo = models().find((m) => m.name === "HarvestPhoto")!;
    const bytes = new Uint8Array([1, 2, 3, 250]);
    const back = decodeRow(photo, JSON.parse(JSON.stringify(encodeRow(photo, { id: "h", harvestId: "x", data: bytes, thumb: null, contentType: "image/jpeg", size: 4 }))));
    expect(Array.from(back.data as Uint8Array)).toEqual([1, 2, 3, 250]);

    const notification = models().find((m) => m.name === "Notification")!;
    expect(decodeRow(notification, { data: null }).data).toBe(Prisma.DbNull);
  });

  it("refuses files that are not AgriTrack backups", () => {
    expect(() => assertBackup({ hello: 1 })).toThrow(/not an AgriTrack backup/);
    expect(() => assertBackup({ format: "agritrack-backup", version: 1, tables: {} })).not.toThrow();
  });
});
