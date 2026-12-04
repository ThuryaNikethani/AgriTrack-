"use client";

import { useActionState } from "react";
import type { Customer } from "@prisma/client";
import { createCustomer, updateCustomer } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";
import { usePinGate } from "@/components/pin-gate";

type CustomerFields = Pick<Customer, "id" | "name" | "type" | "phone" | "notes" | "active">;

export function CustomerForm({ customer }: { customer?: CustomerFields }) {
  const [state, formAction] = useActionState(customer ? updateCustomer : createCustomer, initialActionState);
  const t = useT();
  const f = t.customers.form;
  const guard = useSinglishGuard();
  const pin = usePinGate(customer ? { entity: "customer", id: customer.id } : undefined);
  const e = state.errors ?? {};

  return (
    <form action={formAction} onSubmit={(ev) => pin.onSubmit(ev) && guard.onSubmit(ev)} className="grid gap-3">
      {guard.dialog}
        {pin.dialog}
      {customer && <input type="hidden" name="id" value={customer.id} />}
      <FormMessage state={state} />
      <Field label={f.name} htmlFor="customer-name" error={e.name}>
        <Input id="customer-name" name="name" defaultValue={customer?.name} placeholder={f.namePlaceholder} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={f.type} htmlFor="customer-type" error={e.type}>
          <Select id="customer-type" name="type" defaultValue={customer?.type ?? "EXTERNAL"}>
            <option value="EXTERNAL">{t.common.customerType.EXTERNAL}</option>
            <option value="VILLA">{t.common.customerType.VILLA}</option>
            <option value="TEA_FACTORY">{t.common.customerType.TEA_FACTORY}</option>
          </Select>
        </Field>
        <Field label={f.phone} htmlFor="customer-phone" error={e.phone}>
          <Input
            id="customer-phone"
            name="phone"
            type="tel"
            defaultValue={customer?.phone ?? ""}
            placeholder={f.phonePlaceholder}
            data-no-translit
          />
        </Field>
      </div>
      <Field label={f.notes} htmlFor="customer-notes" error={e.notes}>
        <Textarea id="customer-notes" name="notes" defaultValue={customer?.notes ?? ""} />
      </Field>
      {customer && (
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" name="active" value="on" defaultChecked={customer.active} className="h-4 w-4 accent-green-700" />
          {f.active}
        </label>
      )}
      {!customer && <input type="hidden" name="active" value="on" />}
      <SubmitButton>{customer ? t.common.actions.saveChanges : f.add}</SubmitButton>
    </form>
  );
}
