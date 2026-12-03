"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, X } from "lucide-react";
import { createUser, generateResetCode, resetPassword, type ResetCodeState } from "./actions";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";

export function CreateUserForm() {
  const [state, formAction] = useActionState(createUser, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};

  return (
    <form ref={ref} action={formAction} className="grid gap-3">
      <FormMessage state={state} />
      <Field label="Full name" htmlFor="user-name" error={e.name}>
        <Input id="user-name" name="name" required />
      </Field>
      <Field label="Email" htmlFor="user-email" error={e.email}>
        <Input id="user-email" name="email" type="email" required />
      </Field>
      <Field label="Password" htmlFor="user-password" error={e.password}>
        <Input id="user-password" name="password" type="password" minLength={8} required />
      </Field>
      <Field label="Role" htmlFor="user-role" error={e.role}>
        <Select id="user-role" name="role" defaultValue="STAFF">
          <option value="STAFF">Staff - day-to-day records</option>
          <option value="ADMIN">Admin - full access incl. users</option>
        </Select>
      </Field>
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(resetPassword, initialActionState);

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Reset password
      </Button>
    );
  }

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={userId} />
      <Input name="password" type="password" placeholder="New password" minLength={8} required className="h-8 w-40" />
      <SubmitButton size="sm">Save</SubmitButton>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Cancel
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

  useEffect(() => {
    setHidden(false);
    setCopied(false);
  }, [state]);

  return (
    <div className="flex flex-col items-end gap-1">
      <form
        action={formAction}
        onSubmit={(ev) => {
          if (!confirm(`Create a one-time reset code for ${name}? Any earlier code for ${name} stops working.`)) ev.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={userId} />
        <Button variant="ghost" size="sm" type="submit" disabled={pending}>
          <KeyRound /> Reset code
        </Button>
      </form>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
      {state.code && !hidden && (
        <div className="w-64 rounded-xl border border-gold-300 bg-gold-50 p-3 text-left text-xs text-gray-700 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-green-900">Code for {name}</span>
            <button type="button" aria-label="Close" onClick={() => setHidden(true)} className="text-gray-500 hover:text-gray-800">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="my-2 flex items-center gap-2">
            <span className="font-mono text-2xl font-bold tracking-[0.3em] text-green-900">{state.code}</span>
            <button
              type="button"
              aria-label="Copy code"
              onClick={() => {
                navigator.clipboard?.writeText(state.code!).then(() => setCopied(true), () => {});
              }}
              className="rounded-lg p-1.5 text-green-700 hover:bg-green-100"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <p>
            Valid for 24 hours and works once. Give it to {name}. They open <strong>Forgot password → Enter a code</strong> and
            choose a new password.
          </p>
        </div>
      )}
    </div>
  );
}
