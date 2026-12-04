import { AppShell } from "@/components/layout/app-shell";
import { NotificationBell } from "@/components/layout/notification-bell";
import { UserMenu } from "@/components/layout/user-menu";
import { LanguageSwitcher } from "@/components/language-switcher";
import { prisma } from "@/lib/prisma";
import { syncNotificationsThrottled } from "@/lib/notifications";
import { requireUser } from "@/lib/session";
import { GuideTour } from "@/components/guide/guide-tour";
import { countPendingRequests } from "@/lib/account-requests";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await syncNotificationsThrottled();
  const isAdmin = user.role === "ADMIN";
  const [unread, me, pendingRequests] = await Promise.all([
    prisma.notification.count({ where: { read: false } }),
    prisma.user.findUnique({ where: { id: user.id }, select: { guideSeenAt: true, name: true, username: true } }),
    isAdmin ? countPendingRequests() : 0,
  ]);

  return (
    <AppShell
      isAdmin={isAdmin}
      pendingRequests={pendingRequests}
      unread={unread}
      topbar={
        <>
          <LanguageSwitcher />
          <NotificationBell unread={unread} />
          <UserMenu name={me?.name ?? user.name ?? "User"} username={me?.username ?? user.username} role={user.role} />
        </>
      }
    >
      {children}
      {/* New users see the welcome guide once; anyone can open it again from the Guide page. */}
      <GuideTour isAdmin={isAdmin} autoOpen={!!me && !me.guideSeenAt} />
    </AppShell>
  );
}
