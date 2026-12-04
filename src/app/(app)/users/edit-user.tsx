"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, UserRoundPen } from "lucide-react";
import { updateUser } from "./actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useSinglishGuard } from "@/components/singlish-guard";
import { useT } from "@/i18n/client";

type UserValues = { id: string; name: string; username: string; email: string | null };

/** Pencil button on the Users page that opens a window to change an account's name, username or email. */
export function EditUserButton({ user }: { user: UserValues }) {
  const u = useT().users;
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label={u.edit.button} title={u.edit.button}>
        <Pencil className="h-4 w-4" />
      </Button>
      {open && <EditUserDialog user={user} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditUserDialog({ user, onClose }: { user: UserValues; onClose: () => void }) {
  const u = useT().users;
  const f = u.form;
  const [state, formAction] = useActionState(updateUser, initialActionState);
  const guard = useSinglishGuard();
  const e = state.errors ?? {};
  const id = `edit-user-${user.id}`;

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-green-950/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}
    >
      <form action={formAction} onSubmit={guard.onSubmit} className="grid w-full max-w-md gap-3 rounded-3xl bg-white p-6 shadow-lift">
        {guard.dialog}
        <div className="mb-1 flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-gold-200 to-gold-400 text-green-950">
            <UserRoundPen className="h-5 w-5" />
          </span>
          <h2 id={`${id}-title`} className="text-lg font-bold text-gray-900">
            {u.edit.title(user.name)}
          </h2>
        </div>
        <input type="hidden" name="id" value={user.id} />
        <FormMessage state={state} />
        <Field label={f.name} htmlFor={`${id}-name`} error={e.name}>
          <Input id={`${id}-name`} name="name" defaultValue={user.name} required maxLength={100} />
        </Field>
        <Field label={f.username} htmlFor={`${id}-username`} error={e.username}>
          <Input
            id={`${id}-username`}
            name="username"
            defaultValue={user.username}
            required
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9._\-]{3,30}"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            data-no-translit
          />
          <p className="text-xs text-gray-500">{f.usernameHelp}</p>
        </Field>
        <Field label={f.email} htmlFor={`${id}-email`} error={e.email}>
          <Input id={`${id}-email`} name="email" type="email" defaultValue={user.email ?? ""} placeholder={f.emailPlaceholder} />
        </Field>
        <p className="rounded-xl bg-gold-50 px-3.5 py-2.5 text-xs text-gray-700 ring-1 ring-inset ring-gold-200">{u.edit.usernameNote}</p>
        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {u.edit.cancel}
          </Button>
          <SubmitButton variant="gold">{u.edit.save}</SubmitButton>
        </div>
      </form>
    </div>,
    document.body,
  );
}
