import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { isEmailConfigured } from "@/lib/email";
import { ForgotPasswordForm } from "./forgot-form";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getT()).auth.forgot.meta };
}

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  const f = (await getT()).auth.forgot;
  return (
    <AuthLayout
      title={f.title}
      subtitle={f.subtitle}
      footer={
        <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-green-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> {f.back}
        </Link>
      }
    >
      <ForgotPasswordForm emailEnabled={isEmailConfigured()} />
    </AuthLayout>
  );
}
