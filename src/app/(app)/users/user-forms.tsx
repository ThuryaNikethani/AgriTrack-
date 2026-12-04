"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, X } from "lucide-react";
import { createUser, generateResetCode, resetPassword, type ResetCodeState } from "./actions";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";

export function CreateUserForm() {
  const [state, formAction] = useActionState(createUser, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  const f = useT().users.form;
  const guard = useSinglishGuard();

  return (
    <form ref={ref} action={formAction} onSubmit={guard.onSubmit} className="grid gap-3">
      {guard.dialog}
      <FormMessage state={state} />
      <Field label={f.name} htmlFor="user-name" error={e.name}>
        <Input id="user-name" name="name" required />
      </Field>
      <Field label={f.username} htmlFor="user-username" error={e.username}>
        <Input
          id="user-username"
          name="username"
          required
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9._\-]{3,30}"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          data-no-translit
          placeholder={f.usernamePlaceholder}
        />
        <p className="text-xs text-gray-500">{f.usernameHelp}</p>
      </Field>
      <Field label={f.email} htmlFor="user-email" error={e.email}>
        <Input id="user-email" name="email" type="email" placeholder={f.emailPlaceholder} />
        <p className="text-xs text-gray-500">{f.emailHelp}</p>
      </Field>
      <Field label={f.password} htmlFor="user-password" error={e.password}>
        <Input id="user-password" name="password" type="password" minLength={8} required />
      </Field>
      <Field label={f.role} htmlFor="user-role" error={e.role}>
        <Select id="user-role" name="role" defaultValue="STAFF">
          <option value="STAFF">{f.staffOption}</option>
          <option value="ADMIN">{f.adminOption}</option>
        </Select>
      </Field>
      <SubmitButton>{f.create}</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(resetPassword, initialActionState);
  const t = useT();

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t.users.resetPassword}
      </Button>
    );
  }

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={userId} />
      <Input name="password" type="password" placeholder={t.users.newPassword} minLength={8} required className="h-8 w-40" />
      <SubmitButton size="sm">{t.common.actions.save}</SubmitButton>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
        {t.common.actions.cancel}
      </Button>
      {state.message && (
        <span className={state.ok ? "text-xs text-green-700" : "text-xs text-red-600"}>
          {state.errors?.password?.[0] ?? state.message}
        </span>
      )}
    </form>
  );
}

/** Creates a one-time reset code for a user and shows it to the admin once. */
export function ResetCodeButton({ userId, name }: { userId: string; name: string }) {
  const [state, formAction, pending] = useActionState<ResetCodeState, FormData>(generateResetCode, {});
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(false);
  const tt = useT();
  const rc = tt.users.resetCode;

  useEffect(() => {
    setHidden(false);
    setCopied(false);
  }, [state]);

  return (
    <div className="flex flex-col items-end gap-1">
      <form
        action={formAction}
        onSubmit={(ev) => {
          if (!confirm(rc.confirm(name))) ev.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={userId} />
        <Button variant="ghost" size="sm" type="submit" disabled={pending}>
          <KeyRound /> {rc.button}
        </Button>
      </form>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
      {state.code && !hidden && (
        <div className="w-64 rounded-xl border border-gold-300 bg-gold-50 p-3 text-left text-xs text-gray-700 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-green-900">{rc.codeFor(name)}</span>
            <button type="button" aria-label={tt.common.actions.close} onClick={() => setHidden(true)} className="text-gray-500 hover:text-gray-800">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="my-2 flex items-center gap-2">
            <span className="font-mono text-2xl font-bold tracking-[0.3em] text-green-900">{state.code}</span>
            <button
              type="button"
              aria-label={tt.common.actions.copy}
              onClick={() => {
                navigator.clipboard?.writeText(state.code!).then(() => setCopied(true), () => {});
              }}
              className="rounded-lg p-1.5 text-green-700 hover:bg-green-100"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <p>{rc.help(name)}</p>
        </div>
      )}
    </div>
  );
}
