import Link from "next/link";
import { BookOpen, KeyRound, LifeBuoy, ShieldCheck, UserRound } from "lucide-react";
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
import { buttonVariants } from "@/components/ui/button";
import { RECOVERY_CODE_COUNT, countRecoveryCodes } from "@/lib/reset-codes";

export async function generateMetadata() {
  return { title: (await getT()).account.title };
}

export default async function AccountPage() {
  const sessionUser = await requireUser();
  const t = await getT();
  const a = t.account;
  const [user, recoveryLeft] = await Promise.all([
    prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { name: true, email: true, role: true, createdAt: true, updatedAt: true },
    }),
    countRecoveryCodes(sessionUser.id),
  ]);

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
                <dt className="text-gray-500">{a.email}</dt>
                <dd className="font-semibold text-gray-900">{user?.email}</dd>
              </div>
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
              email={user?.email ?? ""}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
