"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState, type ActionState } from "@/components/form-helpers";
import { toDateInput } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";

const METHODS = ["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"] as const;

/**
 * Form for money received: for one sale (idName "saleId") or for a customer
 * (idName "customerId", used for their oldest unpaid purchases first).
 */
export function PaymentForm({
  action,
  idName,
  idValue,
  balance,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  idName: "saleId" | "customerId";
  idValue: string;
  /** What is still owed (used as the default amount). */
  balance: number;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  const t = useT();
  const p = t.customers.payment;
  const guard = useSinglishGuard();
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={formAction} onSubmit={guard.onSubmit} className="grid gap-3">
      {guard.dialog}
      <input type="hidden" name={idName} value={idValue} />
      <FormMessage state={state} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={p.date} htmlFor={`pay-date-${idValue}`} error={e.date}>
          <Input id={`pay-date-${idValue}`} name="date" type="date" defaultValue={toDateInput(new Date())} required />
        </Field>
        <Field label={p.amount} htmlFor={`pay-amount-${idValue}`} error={e.amount}>
          <Input
            id={`pay-amount-${idValue}`}
            name="amount"
            type="number"
            step="0.01"
            min={0}
            max={balance}
            defaultValue={balance > 0 ? balance : undefined}
            required
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={p.method} htmlFor={`pay-method-${idValue}`}>
          <Select id={`pay-method-${idValue}`} name="method" defaultValue="CASH">
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {t.customers.methods[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={p.note} htmlFor={`pay-note-${idValue}`} error={e.note}>
          <Input id={`pay-note-${idValue}`} name="note" placeholder={p.notePlaceholder} />
        </Field>
      </div>
      <SubmitButton variant="gold">{p.record}</SubmitButton>
    </form>
  );
}
