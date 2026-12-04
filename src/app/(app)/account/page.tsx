import Link from "next/link";
import { BookOpen, Clock, KeyRound, LifeBuoy, ShieldCheck, UserRound, UserX } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { PushToggle } from "@/components/push-toggle";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { ChangePasswordForm } from "./change-password-form";
import { RecoveryCodes } from "./recovery-codes";
import { StartTourButton } from "@/components/guide/guide-tour";
import { Button, buttonVariants } from "@/components/ui/button";
import { AccountRequestForm } from "./account-request";
import { cancelAccountRequest } from "./actions";
import { RECOVERY_CODE_COUNT, countRecoveryCodes } from "@/lib/reset-codes";

export async function generateMetadata() {
  return { title: (await getT()).account.title };
}

export default async function AccountPage() {
  const sessionUser = await requireUser();
  const t = await getT();
  const a = t.account;
  const [user, recoveryLeft, lastRequest] = await Promise.all([
    prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { name: true, username: true, email: true, role: true, createdAt: true, updatedAt: true },
    }),
    countRecoveryCodes(sessionUser.id),
    prisma.accountRequest.findFirst({ where: { userId: sessionUser.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const r = t.requests;
  const pending = lastRequest?.status === "PENDING" ? lastRequest : null;
  const declined = lastRequest?.status === "REJECTED" ? lastRequest : null;

  return (
    <>
      <PageHeader
        title={a.title}
        description={a.description}
      />

      <div className="mb-6">
        <PushToggle />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle icon={UserRound}>{a.profile}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-gray-100 text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-gray-500">{a.name}</dt>
                <dd className="font-semibold text-gray-900">{user?.name}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-gray-500">{a.username}</dt>
                <dd className="font-mono font-semibold text-gray-900">{user?.username}</dd>
              </div>
              {user?.email && (
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-gray-500">{a.email}</dt>
                  <dd className="truncate font-semibold text-gray-900">{user.email}</dd>
                </div>
              )}
              <div className="flex justify-between py-2.5">
                <dt className="text-gray-500">{a.role}</dt>
                <dd>
                  <Badge variant={user?.role === "ADMIN" ? "info" : "default"}>{t.common.roles[user?.role ?? "STAFF"]}</Badge>
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-gray-500">{a.memberSince}</dt>
                <dd className="font-semibold text-gray-900">{t.fmt.date(user?.createdAt)}</dd>
              </div>
            </dl>
            <div className="mt-4 flex items-start gap-3 rounded-xl bg-gold-50 p-3.5 text-sm text-gold-700 ring-1 ring-inset ring-gold-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{a.passwordTip}</p>
            </div>
          </CardContent>
        </Card>

        <Card id="password" className="scroll-mt-24">
          <CardHeader>
            <CardTitle icon={KeyRound}>{a.changePassword.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        </Card>

        <Card id="guide" className="h-fit scroll-mt-24 lg:col-start-1 lg:row-start-2">
          <CardHeader>
            <CardTitle icon={BookOpen}>{t.guide.accountTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-gray-600">{t.guide.accountText}</p>
            <div className="flex flex-wrap gap-2">
              <StartTourButton variant="gold" />
              <Link href="/guide" className={buttonVariants({ variant: "outline" })}>
                <BookOpen /> {t.nav.items["/guide"]}
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card id="recovery" className="scroll-mt-24 lg:col-start-2 lg:row-start-2">
          <CardHeader>
            <CardTitle icon={LifeBuoy}>{a.recovery.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <RecoveryCodes
              remaining={recoveryLeft}
              total={RECOVERY_CODE_COUNT}
              isAdmin={user?.role === "ADMIN"}
              username={user?.username ?? ""}
            />
          </CardContent>
        </Card>

        {user?.role === "STAFF" && (
          <Card id="close-account" className="scroll-mt-24 lg:col-start-2">
            <CardHeader>
              <CardTitle icon={UserX}>{r.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {pending ? (
                <div className="rounded-xl bg-gold-50 p-4 text-sm ring-1 ring-inset ring-gold-200">
                  <p className="flex items-center gap-2 font-semibold text-gold-700">
                    <Clock className="h-4 w-4" /> {r.pendingTitle}
                  </p>
                  <p className="mt-1 text-gray-700">{r.pendingText(r.types[pending.type], t.fmt.date(pending.createdAt))}</p>
                  <p className="mt-2 whitespace-pre-line rounded-lg bg-white/70 p-2.5 text-gray-700">{pending.reason}</p>
                  <form action={cancelAccountRequest} className="mt-3">
                    <input type="hidden" name="id" value={pending.id} />
                    <Button type="submit" variant="outline" size="sm">
                      {r.cancel}
                    </Button>
                  </form>
                </div>
              ) : (
                <>
                  {declined && (
                    <div className="rounded-xl bg-red-50 p-4 text-sm ring-1 ring-inset ring-red-200">
                      <p className="font-semibold text-red-700">{r.rejectedTitle}</p>
                      <p className="mt-1 text-gray-700">
                        {r.types[declined.type]} · {r.rejectedText(t.fmt.date(declined.decidedAt))}
                      </p>
                      {declined.adminNote && (
                        <p className="mt-1 text-gray-700">
                          <span className="font-medium">{r.adminNoteLabel}:</span> {declined.adminNote}
                        </p>
                      )}
                    </div>
                  )}
                  <p className="text-sm text-gray-600">{r.intro}</p>
                  <AccountRequestForm />
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
