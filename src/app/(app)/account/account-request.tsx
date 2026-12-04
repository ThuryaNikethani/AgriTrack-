"use client";

import { useActionState, useState } from "react";
import { Send } from "lucide-react";
import { requestAccountClosure } from "./actions";
import { Field, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useSinglishGuard } from "@/components/singlish-guard";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

const TYPES = ["DISABLE", "DELETE"] as const;

/** Form where a staff member asks an admin to disable or delete their account. */
export function AccountRequestForm() {
  const [state, formAction] = useActionState(requestAccountClosure, initialActionState);
  const [type, setType] = useState<(typeof TYPES)[number]>("DISABLE");
  const t = useT();
  const r = t.requests;
  const guard = useSinglishGuard();
  const e = state.errors ?? {};

  return (
    <form
      action={formAction}
      onSubmit={(ev) => {
        if (!confirm(r.confirmSend)) {
          ev.preventDefault();
          return;
        }
        guard.onSubmit(ev);
      }}
      className="grid gap-4"
    >
      {guard.dialog}
      <FormMessage state={state} />
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[14px] font-semibold text-gray-700">{r.type}</legend>
        {TYPES.map((value) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer gap-3 rounded-xl border p-3 transition",
              type === value ? "border-green-500 bg-green-50/60 ring-1 ring-green-500" : "border-gray-200 hover:border-gray-300",
            )}
          >
            <input
              type="radio"
              name="type"
              value={value}
              checked={type === value}
              onChange={() => setType(value)}
              className="mt-1 accent-green-700"
            />
            <span>
              <span className="block text-sm font-semibold text-gray-900">{r.types[value]}</span>
              <span className="block text-xs text-gray-600">{r.typeHelp[value]}</span>
            </span>
          </label>
        ))}
        {e.type && <p className="text-xs text-red-600">{e.type[0]}</p>}
      </fieldset>
      <Field label={r.reason} htmlFor="request-reason" error={e.reason}>
        <Textarea id="request-reason" name="reason" placeholder={r.reasonPlaceholder} required minLength={5} maxLength={500} />
      </Field>
      <div>
        <SubmitButton variant={type === "DELETE" ? "destructive" : "default"}>
          <Send /> {r.send}
        </SubmitButton>
      </div>
    </form>
  );
}
