import { prisma } from "@/lib/prisma";
import { isPushConfigured, sendPush } from "@/lib/push";
import { dictionaries } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

const localeOf = (l: string): Locale => (l === "si" ? "si" : "en");

/** Phone alert to every active admin, in each admin's language. */
export async function notifyAdminsOfRequest(userName: string, type: "DISABLE" | "DELETE") {
  if (!isPushConfigured()) return;
  try {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN", active: true }, select: { id: true, locale: true } });
    for (const a of admins) {
      const r = dictionaries[localeOf(a.locale)].requests;
      await sendPush(
        { title: r.pushTitle, body: r.pushToAdmin(userName, r.types[type]), url: "/users#requests", tag: "account-request" },
        { userId: a.id },
      );
    }
  } catch (error) {
    console.error("Could not notify admins", error);
  }
}

/** Phone alert to the staff member when their request is decided. */
export async function notifyUserOfDecision(userId: string, approved: boolean) {
  if (!isPushConfigured()) return;
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
    if (!user) return;
    const r = dictionaries[localeOf(user.locale)].requests;
    await sendPush(
      { title: r.pushTitle, body: approved ? r.pushApproved : r.pushRejected, url: "/account#close-account", tag: "account-request" },
      { userId },
    );
  } catch (error) {
    console.error("Could not notify user", error);
  }
}

/** Requests waiting for an admin (for the Users menu badge). */
export function countPendingRequests() {
  return prisma.accountRequest.count({ where: { status: "PENDING" } });
}
