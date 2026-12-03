import { AuthLayout } from "@/components/auth-layout";
import { LoginForm } from "./login-form";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getT()).auth.login.meta };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const { reset } = await searchParams;
  const l = (await getT()).auth.login;
  return (
    <AuthLayout
      title={l.title}
      subtitle={l.subtitle}
      footer={<>{l.footer}</>}
    >
      {reset === "1" && (
        <p className="mb-5 rounded-xl bg-green-50 px-3.5 py-2.5 text-sm font-medium text-green-800 ring-1 ring-inset ring-green-200">
          {l.resetDone}
        </p>
      )}
      <LoginForm />
    </AuthLayout>
  );
}
