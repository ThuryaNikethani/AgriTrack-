"use client";

import { useActionState } from "react";
import Link from "next/link";
import { LogIn, UserRound } from "lucide-react";
import { loginAction } from "./actions";
import { Label } from "@/components/ui/form-controls";
import { IconInput, PasswordInput } from "@/components/password-input";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useT } from "@/i18n/client";

export function LoginForm() {
  const [state, formAction] = useActionState(loginAction, initialActionState);
  const l = useT().auth.login;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <FormMessage state={state} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="username">{l.username}</Label>
        <IconInput
          icon={UserRound}
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={l.usernamePlaceholder}
          required
          autoFocus
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{l.password}</Label>
          <Link href="/forgot-password" className="text-xs font-semibold text-green-700 hover:text-green-800 hover:underline">
            {l.forgot}
          </Link>
        </div>
        <PasswordInput id="password" name="password" autoComplete="current-password" placeholder={l.passwordPlaceholder} required />
      </div>
      <SubmitButton size="lg" className="mt-1 h-12 w-full text-base">
        <LogIn /> {l.signIn}
      </SubmitButton>
    </form>
  );
}
