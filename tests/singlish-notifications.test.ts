import { describe, expect, it, vi } from "vitest";
import { hasLatin, hasSinhala, looksLikeSinglish, soundKey, toSinglish, toSinhala } from "@/lib/singlish";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/push", () => ({ isPushConfigured: () => false, sendPush: async () => {} }));
vi.mock("@/auth", () => ({ auth: async () => null }));

const { renderNotification } = await import("@/lib/notifications");
const { dictionaries } = await import("@/i18n/dictionaries");

describe("Singlish", () => {
  it("turns Singlish into Sinhala letters", () => {
    expect(toSinhala("miris")).toBe("මිරිස්");
    expect(toSinhala("pohora")).toBe("පොහොර");
  });

  it("turns Sinhala back into Singlish", () => {
    expect(toSinglish("මිරිස්")).toBe("miris");
    expect(toSinglish(toSinhala("thakkali"))).toBe("thakkali");
  });

  it("matches words that sound the same however they are spelt", () => {
    expect(soundKey("thakkali")).toBe(soundKey("takali"));
    expect(soundKey("gowa")).toBe(soundKey("gova"));
  });

  it("knows English words from Singlish", () => {
    const english = new Set(["tomato", "fertilizer"]);
    expect(looksLikeSinglish("thakkali", english)).toBe(true);
    expect(looksLikeSinglish("tomato", english)).toBe(false);
  });

  it("tells Sinhala and English letters apart", () => {
    expect(hasSinhala("තක්කාලි")).toBe(true);
    expect(hasSinhala("tomato")).toBe(false);
    expect(hasLatin("tomato")).toBe(true);
  });
});

describe("alerts", () => {
  const unpaid = {
    type: "PAYMENT_OVERDUE" as const,
    title: "",
    message: "",
    data: { kind: "payment", name: "Tea Factory", amount: 750, count: 1, days: 20 },
  };

  it("show an unpaid-sale alert in English and Sinhala", () => {
    const en = renderNotification(unpaid, dictionaries.en);
    expect(en.title).toBe("Tea Factory has not paid yet");
    expect(en.message).toContain("LKR 750.00");
    const si = renderNotification(unpaid, dictionaries.si);
    expect(si.title).toBe("Tea Factory තවම මුදල් ගෙවා නැත");
    expect(si.message).toContain("දින 20");
  });

  it("show low stock with the amount left", () => {
    const n = renderNotification(
      { type: "LOW_STOCK", title: "", message: "", data: { kind: "fertilizer", name: "Urea", quantity: 2, unit: "kg", reorderLevel: 5 } },
      dictionaries.en,
    );
    expect(n.title).toBe("Urea is running low");
    expect(n.message).toContain("2 kg");
  });

  it("keep the saved text of old alerts without data", () => {
    expect(renderNotification({ type: "LOW_STOCK", title: "Old title", message: "Old text", data: null }, dictionaries.si)).toEqual({
      title: "Old title",
      message: "Old text",
    });
  });
});
