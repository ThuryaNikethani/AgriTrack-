import Link from "next/link";
import { ArrowLeft, LinkIcon } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { buttonVariants } from "@/components/ui/button";
import { findValidToken } from "@/lib/password-reset";
import { ResetPasswordForm } from "./reset-form";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getT()).auth.reset.meta };
}
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const record = await findValidToken(token);
  const t = await getT();
  const r = t.auth.reset;

  const back = (
    <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-green-700 hover:underline">
      <ArrowLeft className="h-4 w-4" /> {t.auth.forgot.back}
    </Link>
  );

  if (!record) {
    return (
      <AuthLayout title={r.expiredTitle} subtitle={r.expiredSubtitle} footer={back}>
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-100 text-gold-700">
            <LinkIcon className="h-6 w-6" />
          </span>
          <p className="text-sm text-gray-600">{r.expiredText}</p>
          <Link href="/forgot-password" className={buttonVariants({ size: "lg", className: "w-full" })}>
            {r.requestNew}
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={r.title}
      subtitle={r.subtitle(record.user.username)}
      footer={back}
    >
      <ResetPasswordForm token={token} />
    </AuthLayout>
  );
}
