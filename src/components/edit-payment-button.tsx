"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Wallet } from "lucide-react";
import { updatePayment } from "@/app/(app)/sales/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useSinglishGuard } from "@/components/singlish-guard";
import { usePinGate } from "@/components/pin-gate";
import { useT } from "@/i18n/client";

const METHODS = ["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"] as const;

type PaymentValues = {
  id: string;
  /** yyyy-mm-dd */
  date: string;
  amount: number;
  method: (typeof METHODS)[number];
  note: string | null;
};

/** Pencil button that opens a small window to change a payment. */
export function EditPaymentButton({ payment }: { payment: PaymentValues }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label={t.customers.payment.edit} title={t.customers.payment.edit}>
        <Pencil className="h-4 w-4" />
      </Button>
      {open && <EditPaymentDialog payment={payment} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditPaymentDialog({ payment, onClose }: { payment: PaymentValues; onClose: () => void }) {
  const t = useT();
  const p = t.customers.payment;
  const [state, formAction] = useActionState(updatePayment, initialActionState);
  const guard = useSinglishGuard();
  const pin = usePinGate({ entity: "payment", id: payment.id });
  const e = state.errors ?? {};
  const id = `edit-pay-${payment.id}`;

  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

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
      <form action={formAction} onSubmit={(ev) => pin.onSubmit(ev) && guard.onSubmit(ev)} className="grid w-full max-w-md gap-3 rounded-3xl bg-white p-6 shadow-lift">
        {guard.dialog}
        {pin.dialog}
        <div className="mb-1 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-gold-200 to-gold-400 text-green-950">
            <Wallet className="h-5 w-5" />
          </span>
          <h2 id={`${id}-title`} className="text-lg font-bold text-gray-900">
            {p.edit}
          </h2>
        </div>
        <input type="hidden" name="id" value={payment.id} />
        <FormMessage state={state} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={p.date} htmlFor={`${id}-date`} error={e.date}>
            <Input id={`${id}-date`} name="date" type="date" defaultValue={payment.date} required />
          </Field>
          <Field label={p.amount} htmlFor={`${id}-amount`} error={e.amount}>
            <Input id={`${id}-amount`} name="amount" type="number" step="0.01" min={0} defaultValue={payment.amount} required />
          </Field>
        </div>
        <Field label={p.method} htmlFor={`${id}-method`}>
          <Select id={`${id}-method`} name="method" defaultValue={payment.method}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {t.customers.methods[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={p.note} htmlFor={`${id}-note`} error={e.note}>
          <Input id={`${id}-note`} name="note" defaultValue={payment.note ?? ""} placeholder={p.notePlaceholder} />
        </Field>
        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {p.cancel}
          </Button>
          <SubmitButton variant="gold">{p.save}</SubmitButton>
        </div>
      </form>
    </div>,
    document.body,
  );
}
