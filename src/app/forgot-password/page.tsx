import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { isEmailConfigured } from "@/lib/email";
import { ForgotPasswordForm } from "./forgot-form";

export const metadata = { title: "Forgot password" };

export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Forgot password?"
      subtitle="Get a code on your phone, or use a code from your administrator, to choose a new password."
      footer={
        <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-green-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm emailEnabled={isEmailConfigured()} />
    </AuthLayout>
  );
}
