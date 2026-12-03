"use client";

import { useActionState, useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Mail, Send, ShieldCheck, Smartphone } from "lucide-react";
import { requestPasswordReset, requestPhoneCode, resetPasswordWithCodeAction } from "./actions";
import { Field, Label } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { IconInput, PasswordInput, PasswordStrength } from "@/components/password-input";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useT } from "@/i18n/client";

/**
 * Step 1: enter the email and get a code on the phone (or a link by email).
 * Step 2: enter the code - from the phone, from the admin, or a recovery code -
 * and choose a new password.
 */
export function ForgotPasswordForm({ emailEnabled }: { emailEnabled: boolean }) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [phoneState, phoneAction] = useActionState(requestPhoneCode, initialActionState);
  const [linkState, linkAction] = useActionState(requestPasswordReset, initialActionState);
  const f = useT().auth.forgot;

  // Move on to entering the code once it has been sent.
  useEffect(() => {
    if (phoneState.ok) setStep("code");
  }, [phoneState]);

  if (step === "code") {
    return <CodeStep email={email} sentMessage={phoneState.ok ? phoneState.message : undefined} onBack={() => setStep("email")} />;
  }

  const e = phoneState.errors ?? linkState.errors ?? {};
  return (
    <div className="flex flex-col gap-5">
      <FormMessage state={linkState.message ? linkState : phoneState} />
      <form action={phoneAction} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">{f.email}</Label>
          <IconInput
            icon={Mail}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(ev) => setEmail(ev.target.value)}
            required
            autoFocus
          />
          {e.email && <p className="text-xs font-medium text-red-600">{e.email[0]}</p>}
        </div>
        <SubmitButton size="lg" className="h-12 w-full text-base">
          <Smartphone /> {f.sendCode}
        </SubmitButton>
        {emailEnabled && (
          <Button formAction={linkAction} type="submit" variant="outline" size="lg" className="h-12 w-full text-base">
            <Send /> {f.emailLink}
          </Button>
        )}
      </form>

      <div className="rounded-2xl border border-gold-200 bg-gold-50 p-4 text-sm text-gray-700">
        <p className="font-semibold text-green-900">{f.haveCode}</p>
        <p className="mt-1">{f.haveCodeText}</p>
        <Button type="button" variant="secondary" className="mt-3" onClick={() => setStep("code")}>
          <ShieldCheck /> {f.enterCode}
        </Button>
      </div>
    </div>
  );
}

function CodeStep({ email, sentMessage, onBack }: { email: string; sentMessage?: string; onBack: () => void }) {
  const [state, formAction] = useActionState(resetPasswordWithCodeAction, initialActionState);
  const [newPassword, setNewPassword] = useState("");
  const e = state.errors ?? {};
  const f = useT().auth.forgot;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {sentMessage && !state.message && (
        <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{sentMessage}</p>
      )}
      <FormMessage state={state} />
      <Field label={f.email} htmlFor="code-email" error={e.email}>
        <IconInput
          icon={Mail}
          id="code-email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={email}
          placeholder="you@example.com"
          required
          autoFocus={!email}
        />
      </Field>
      <Field label={f.code} htmlFor="code" error={e.code}>
        <IconInput
          icon={KeyRound}
          id="code"
          name="code"
          autoComplete="one-time-code"
          placeholder={f.codePlaceholder}
          className="font-mono tracking-widest"
          required
          autoFocus={Boolean(email)}
        />
        <p className="text-xs text-gray-500">
          {f.codeHint}
        </p>
      </Field>
      <Field label={f.newPassword} htmlFor="newPassword" error={e.newPassword}>
        <PasswordInput
          id="newPassword"
          name="newPassword"
          autoComplete="new-password"
          minLength={8}
          required
          onValueChange={setNewPassword}
        />
        <PasswordStrength value={newPassword} />
      </Field>
      <Field label={f.confirmPassword} htmlFor="confirmPassword" error={e.confirmPassword}>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" required />
      </Field>
      <SubmitButton size="lg" className="h-12 w-full text-base">
        <KeyRound /> {f.reset}
      </SubmitButton>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-green-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> {f.sendNew}
      </button>
    </form>
  );
}
