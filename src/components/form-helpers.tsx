"use client";

import { useFormStatus } from "react-dom";
import Link from "next/link";
import { ArrowRight, Trash2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { usePinGate } from "@/components/pin-gate";
import type { PinEntity } from "@/lib/change-pin";

/** Standard result returned by every server action that backs a form. */
export type ActionState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[] | undefined>;
  /** Pages that help fix the problem, shown under the message. */
  links?: { href: string; label: string }[];
};

export const initialActionState: ActionState = {};

export function SubmitButton({ children, ...props }: ButtonProps) {
  const { pending } = useFormStatus();
  const t = useT();
  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending ? t.common.actions.saving : children}
    </Button>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  const className = state.ok
    ? "rounded-xl bg-green-50 px-3.5 py-2.5 text-sm font-medium text-green-800 ring-1 ring-inset ring-green-200"
    : "rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 ring-1 ring-inset ring-red-200";
  if (!state.links?.length) return <p className={className}>{state.message}</p>;
  return (
    <div className={className}>
      <p>{state.message}</p>
      <ul className="mt-2 space-y-1">
        {state.links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:text-red-900">
              {l.label} <ArrowRight className="size-3.5" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Small form that calls a server action after a confirmation prompt. With
 * `pin`, someone who did not enter the record is asked for the change PIN.
 */
export function DeleteButton({
  action,
  id,
  confirmText,
  pin,
}: {
  action: (formData: FormData) => void | Promise<void>;
  id: string;
  confirmText?: string;
  pin?: PinEntity;
}) {
  const t = useT();
  const gate = usePinGate(pin ? { entity: pin, id } : undefined);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Asked once: the second submit (after the PIN) is already confirmed.
        if (!(pin && gate.ready()) && !confirm(confirmText ?? t.common.actions.confirmDelete)) {
          e.preventDefault();
          return;
        }
        gate.onSubmit(e);
      }}
    >
      {gate.dialog}
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="icon" aria-label={t.common.actions.delete} title={t.common.actions.delete}>
        <Trash2 className="text-red-600" />
      </Button>
    </form>
  );
}
