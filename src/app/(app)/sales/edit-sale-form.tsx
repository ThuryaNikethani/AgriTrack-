"use client";

import { useActionState } from "react";
import { updateSale } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";
import { usePinGate } from "@/components/pin-gate";
import type { CustomerOption } from "./sale-form";

type HarvestChoice = { id: string; date: string; availableKg: number };

/** Change a recorded sale. Its payments are kept. */
export function EditSaleForm({
  sale,
  customers,
  harvests,
}: {
  sale: {
    id: string;
    customerId: string;
    harvestId: string | null;
    saleDate: string;
    quantityKg: number;
    unitPrice: number;
    notes: string | null;
  };
  customers: CustomerOption[];
  /** Harvests of the sale's crop, with kg left (counting this sale as not sold). */
  harvests: HarvestChoice[];
}) {
  const [state, formAction] = useActionState(updateSale, initialActionState);
  const t = useT();
  const c = t.customers.sale;
  const f = t.sales.form;
  const guard = useSinglishGuard();
  const pin = usePinGate({ entity: "sale", id: sale.id });
  const e = state.errors ?? {};

  return (
    <form action={formAction} onSubmit={(ev) => pin.onSubmit(ev) && guard.onSubmit(ev)} className="grid gap-3">
      {guard.dialog}
        {pin.dialog}
      <input type="hidden" name="id" value={sale.id} />
      <FormMessage state={state} />
      <Field label={c.customer} htmlFor="edit-customer" error={e.customerId}>
        <Select id="edit-customer" name="customerId" defaultValue={sale.customerId}>
          {customers.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      </Field>
      {harvests.length > 0 && (
        <Field label={c.harvest} htmlFor="edit-harvest" error={e.harvestId}>
          <Select id="edit-harvest" name="harvestId" defaultValue={sale.harvestId ?? ""}>
            <option value="">{c.anyHarvest}</option>
            {harvests.map((h) => (
              <option key={h.id} value={h.id}>
                {c.harvestOption(t.fmt.date(h.date), t.fmt.number(h.availableKg, 3))}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label={f.date} htmlFor="edit-date" error={e.saleDate}>
        <Input id="edit-date" name="saleDate" type="date" defaultValue={sale.saleDate} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={c.quantityKg} htmlFor="edit-qty" error={e.quantityKg}>
          <Input id="edit-qty" name="quantityKg" type="number" step="0.001" min={0} defaultValue={sale.quantityKg} required />
        </Field>
        <Field label={f.unitPrice} htmlFor="edit-price" error={e.unitPrice}>
          <Input id="edit-price" name="unitPrice" type="number" step="0.01" min={0} defaultValue={sale.unitPrice} required />
        </Field>
      </div>
      <Field label={f.notes} htmlFor="edit-notes" error={e.notes}>
        <Textarea id="edit-notes" name="notes" defaultValue={sale.notes ?? ""} />
      </Field>
      <SubmitButton>{t.common.actions.saveChanges}</SubmitButton>
    </form>
  );
}
