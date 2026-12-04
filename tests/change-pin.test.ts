import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";

// A small in-memory stand-in for the tables the change PIN uses.
const db = {
  pinHash: "" as string | null,
  user: { pinFailedAttempts: 0, pinLockedUntil: null as Date | null },
  creator: null as { userId: string | null; userName: string } | null,
};
vi.mock("@/lib/prisma", () => ({
  prisma: {
    appSetting: { findUnique: async () => (db.pinHash ? { key: "changePinHash", value: db.pinHash } : null) },
    user: {
      findUnique: async () => ({ ...db.user }),
      update: async ({ data }: { data: Partial<typeof db.user> }) => Object.assign(db.user, data),
    },
    auditLog: { findFirst: async () => db.creator },
  },
}));

const { checkPin, makePinPass, pinPassValid, mayChange, PIN_MAX_TRIES } = await import("@/lib/change-pin");

beforeEach(async () => {
  db.pinHash = await bcrypt.hash("4826", 4);
  db.user = { pinFailedAttempts: 0, pinLockedUntil: null };
  db.creator = null;
  process.env.AUTH_SECRET = "test-secret";
});

describe("change PIN", () => {
  it("accepts the right PIN and counts wrong ones", async () => {
    expect(await checkPin("u1", "4826")).toEqual({ ok: true });
    expect(await checkPin("u1", "1111")).toEqual({ ok: false, reason: "wrong", triesLeft: PIN_MAX_TRIES - 1 });
    expect(await checkPin("u1", "4826")).toEqual({ ok: true });
    expect(db.user.pinFailedAttempts).toBe(0);
  });

  it("locks after too many wrong PINs, even against the right one", async () => {
    let last;
    for (let i = 0; i < PIN_MAX_TRIES; i++) last = await checkPin("u1", "0000");
    expect(last).toMatchObject({ ok: false, reason: "locked" });
    expect(await checkPin("u1", "4826")).toMatchObject({ ok: false, reason: "locked" });
  });

  it("says when no PIN has been set", async () => {
    db.pinHash = null;
    expect(await checkPin("u1", "4826")).toEqual({ ok: false, reason: "notSet" });
  });

  it("gives a pass that works only for the same user and record", () => {
    const pass = makePinPass("u1", "sale", "s1");
    expect(pinPassValid(pass, "u1", "sale", "s1")).toBe(true);
    expect(pinPassValid(pass, "u2", "sale", "s1")).toBe(false);
    expect(pinPassValid(pass, "u1", "sale", "s2")).toBe(false);
    expect(pinPassValid(pass, "u1", "payment", "s1")).toBe(false);
    expect(pinPassValid(`1.${pass.split(".")[1]}`, "u1", "sale", "s1")).toBe(false); // expired / changed
  });

  it("lets the person who entered a record change it without the PIN", async () => {
    const empty = new FormData();
    db.creator = { userId: "u1", userName: "Nimal" };
    expect(await mayChange("expense", "e1", "u1", empty)).toBe(true);
    expect(await mayChange("expense", "e1", "u2", empty)).toBe(false);
    db.creator = null; // entered before the activity log
    expect(await mayChange("expense", "e1", "u1", empty)).toBe(false);
    const withPass = new FormData();
    withPass.set("pinPass", makePinPass("u2", "expense", "e1"));
    expect(await mayChange("expense", "e1", "u2", withPass)).toBe(true);
  });
});
