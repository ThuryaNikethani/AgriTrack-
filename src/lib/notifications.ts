import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isPushConfigured, sendPush } from "@/lib/push";
import { getTiming } from "@/lib/harvest";
import { getStockStatus } from "@/lib/stock";
import { cropName } from "@/lib/vegetables";
import { LOCALES } from "@/i18n/config";
import { dictionaries, type Dictionary } from "@/i18n/dictionaries";

/** Values saved with an alert so its text can be shown in either language. */
export type NotificationData = {
  kind: "fertilizer" | "item" | "harvest";
  name: string;
  quantity?: number;
  unit?: string;
  reorderLevel?: number;
  date?: string;
  days?: number;
  bed?: string | null;
};

type Candidate = {
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  dedupeKey: string;
  data: NotificationData;
};

type AlertLike = { type: NotificationType; title: string; message: string; data?: Prisma.JsonValue | null };

/** Title and message of an alert in the given language (older alerts without data keep their saved text). */
export function renderNotification(n: AlertLike, t: Dictionary): { title: string; message: string } {
  const d = n.data as NotificationData | null | undefined;
  if (!d || typeof d !== "object" || !("kind" in d)) return { title: n.title, message: n.message };
  const m = t.notifications;
  const num = (v?: number) => t.fmt.number(v ?? 0);
  if (d.kind === "harvest") {
    const crop = cropName(d.name, t.locale);
    const date = t.fmt.date(d.date);
    return n.type === "HARVEST_OVERDUE"
      ? { title: m.overdueTitle(crop), message: m.overdueMessage(crop, d.bed ?? null, date, d.days ?? 0) }
      : { title: m.dueTitle(crop, d.days ?? 0), message: m.dueMessage(crop, d.bed ?? null, date) };
  }
  const unit = d.unit ?? "";
  if (n.type === "OUT_OF_STOCK") {
    return {
      title: m.outTitle(d.name),
      message: d.kind === "fertilizer" ? m.outFertilizer(d.name) : m.outItem(d.name),
    };
  }
  const low = d.kind === "fertilizer" ? m.lowFertilizer : m.lowItem;
  return { title: m.lowTitle(d.name), message: low(num(d.quantity), unit, num(d.reorderLevel)) };
}

/** Builds the list of alerts that should currently be active. */
async function buildCandidates(): Promise<Candidate[]> {
  const [fertilizers, items, pendingHarvests] = await Promise.all([
    prisma.fertilizer.findMany(),
    prisma.inventoryItem.findMany(),
    prisma.harvest.findMany({
      where: { actualDate: null },
      include: { crop: { select: { id: true, name: true, bedLocation: true, status: true } } },
    }),
  ]);

  const en = dictionaries.en;
  const candidates: Candidate[] = [];
  const add = (c: Omit<Candidate, "title" | "message">) => {
    // English text is kept in the row as well (e-mails and older screens use it).
    const { title, message } = renderNotification({ ...c, title: "", message: "", data: c.data }, en);
    candidates.push({ ...c, title, message });
  };

  for (const f of fertilizers) {
    const status = getStockStatus(f.currentStock, f.reorderLevel);
    if (status === "OK") continue;
    add({
      type: status === "OUT" ? "OUT_OF_STOCK" : "LOW_STOCK",
      link: `/fertilizers/${f.id}`,
      dedupeKey: `${status}:fertilizer:${f.id}`,
      data: { kind: "fertilizer", name: f.name, quantity: f.currentStock, unit: f.unit, reorderLevel: f.reorderLevel },
    });
  }

  for (const i of items) {
    const status = getStockStatus(i.quantity, i.reorderLevel);
    if (status === "OK") continue;
    add({
      type: status === "OUT" ? "OUT_OF_STOCK" : "LOW_STOCK",
      link: "/inventory",
      dedupeKey: `${status}:item:${i.id}`,
      data: { kind: "item", name: i.name, quantity: i.quantity, unit: i.unit, reorderLevel: i.reorderLevel },
    });
  }

  for (const h of pendingHarvests) {
    if (h.crop.status === "COMPLETED" || h.crop.status === "FAILED") continue;
    const { status, days } = getTiming(h);
    if (status !== "OVERDUE" && status !== "DUE_SOON") continue;
    add({
      type: status === "OVERDUE" ? "HARVEST_OVERDUE" : "HARVEST_DUE",
      link: `/harvests/${h.id}/record`,
      dedupeKey: `${status === "OVERDUE" ? "HARVEST_OVERDUE" : "HARVEST_DUE"}:${h.id}`,
      data: {
        kind: "harvest",
        name: h.crop.name,
        bed: h.crop.bedLocation,
        date: h.scheduledDate.toISOString(),
        days,
      },
    });
  }

  return candidates;
}

/**
 * Creates notifications for new alert conditions, refreshes the details of
 * existing ones (e.g. the stock left) and removes the ones that are no longer
 * true (e.g. stock was refilled or the harvest was recorded).
 */
export async function syncNotifications() {
  const candidates = await buildCandidates();
  const keys = candidates.map((c) => c.dedupeKey);

  await prisma.notification.deleteMany({ where: { dedupeKey: { notIn: keys } } });

  const existing = await prisma.notification.findMany({
    where: { dedupeKey: { in: keys } },
    select: { dedupeKey: true, title: true, message: true, data: true },
  });
  const byKey = new Map(existing.map((e) => [e.dedupeKey, e]));
  const fresh = candidates.filter((c) => !byKey.has(c.dedupeKey));

  for (const c of candidates) {
    const old = byKey.get(c.dedupeKey);
    if (old && (old.message !== c.message || old.title !== c.title || JSON.stringify(old.data) !== JSON.stringify(c.data))) {
      await prisma.notification.update({
        where: { dedupeKey: c.dedupeKey },
        data: { title: c.title, message: c.message, data: c.data },
      });
    }
  }

  if (fresh.length > 0) {
    await prisma.notification.createMany({ data: fresh, skipDuplicates: true });
  }
  const pushed = await pushNewNotifications();
  return { active: candidates.length, created: fresh.length, pushed };
}

/** Max alerts sent as separate phone notifications; any more are grouped into one summary. */
const MAX_INDIVIDUAL_PUSHES = 3;

/**
 * Sends alerts that have not been pushed yet to every registered phone, in
 * each user's chosen language. Each alert is claimed (pushed = true) before
 * sending, so two syncs running at the same time never send the same alert twice.
 */
async function pushNewNotifications(): Promise<number> {
  const pending = await prisma.notification.findMany({
    where: { pushed: false },
    orderBy: { createdAt: "asc" },
  });
  const claimed: typeof pending = [];
  for (const n of pending) {
    const { count } = await prisma.notification.updateMany({ where: { id: n.id, pushed: false }, data: { pushed: true } });
    if (count === 1) claimed.push(n);
  }
  if (claimed.length === 0 || !isPushConfigured()) return 0;

  for (const locale of LOCALES) {
    const t = dictionaries[locale];
    const texts = claimed.map((n) => ({ n, ...renderNotification(n, t) }));
    if (texts.length <= MAX_INDIVIDUAL_PUSHES) {
      for (const { n, title, message } of texts) {
        await sendPush({ title, body: message, url: n.link ?? "/notifications", tag: n.dedupeKey }, { locale });
      }
    } else {
      const titles = texts.slice(0, 3).map((x) => x.title);
      await sendPush(
        {
          title: t.notifications.summaryTitle(texts.length),
          body: `${titles.join(" · ")}${texts.length > 3 ? t.notifications.andMore(texts.length - 3) : ""}`,
          url: "/notifications",
          tag: "agritrack-summary",
        },
        { locale },
      );
    }
  }
  return claimed.length;
}

/** Re-checks alerts right after stock changes, so low-stock pushes go out immediately. */
export async function refreshAlerts() {
  try {
    await syncNotifications();
  } catch (error) {
    console.error("Notification sync failed", error);
  }
}

let lastSync = 0;

/** Throttled sync used while rendering pages (at most once per minute per server instance). */
export async function syncNotificationsThrottled() {
  if (Date.now() - lastSync < 60_000) return;
  lastSync = Date.now();
  try {
    await syncNotifications();
  } catch (error) {
    console.error("Notification sync failed", error);
  }
}
