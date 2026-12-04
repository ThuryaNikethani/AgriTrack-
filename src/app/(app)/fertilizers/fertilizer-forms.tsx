"use client";

import { useActionState, useEffect, useRef } from "react";
import type { Fertilizer } from "@prisma/client";
import { createFertilizer, recordPurchase, recordUsage, updateFertilizer } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState, type ActionState } from "@/components/form-helpers";
import { toDateInput } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";
import { usePinGate } from "@/components/pin-gate";
import { SuggestInput, type Suggestion } from "@/components/suggest-input";

/** Clears a form after a successful submission. */
function useResetOnSuccess(state: ActionState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

export type FertilizerSuggestions = { names: Suggestion[]; suppliers: Suggestion[]; units: Suggestion[] };

export function FertilizerForm({
  fertilizer,
  suggestions = { names: [], suppliers: [], units: [] },
}: {
  fertilizer?: Fertilizer;
  suggestions?: FertilizerSuggestions;
}) {
  const [state, formAction] = useActionState(fertilizer ? updateFertilizer : createFertilizer, initialActionState);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.fertilizers.form;
  const guard = useSinglishGuard();
  const pin = usePinGate(fertilizer ? { entity: "fertilizer", id: fertilizer.id } : undefined);

  return (
    <form action={formAction} onSubmit={(ev) => pin.onSubmit(ev) && guard.onSubmit(ev)} className="grid gap-4 sm:grid-cols-2">
      {guard.dialog}
        {pin.dialog}
      {fertilizer && <input type="hidden" name="id" value={fertilizer.id} />}
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label={f.name} htmlFor="name" error={e.name}>
        <SuggestInput
          id="name"
          name="name"
          options={suggestions.names}
          defaultValue={fertilizer?.name}
          placeholder={f.namePlaceholder}
          required
        />
      </Field>
      <Field label={f.type} htmlFor="type" error={e.type}>
        <Select id="type" name="type" defaultValue={fertilizer?.type ?? "ORGANIC"}>
          <option value="ORGANIC">{t.common.fertilizerType.ORGANIC}</option>
          <option value="CHEMICAL">{t.common.fertilizerType.CHEMICAL}</option>
        </Select>
      </Field>
      <Field label={f.unit} htmlFor="unit" error={e.unit}>
        <SuggestInput
          id="unit"
          name="unit"
          options={suggestions.units}
          pickValue="value"
          defaultValue={fertilizer?.unit ?? "kg"}
          placeholder={f.unitPlaceholder}
          data-no-translit
          required
        />
      </Field>
      {!fertilizer && (
        <Field label={f.openingStock} htmlFor="currentStock" error={e.currentStock}>
          <Input id="currentStock" name="currentStock" type="number" step="0.01" min={0} defaultValue={0} />
        </Field>
      )}
      <Field label={f.reorderLevel} htmlFor="reorderLevel" error={e.reorderLevel}>
        <Input
          id="reorderLevel"
          name="reorderLevel"
          type="number"
          step="0.01"
          min={0}
          defaultValue={fertilizer?.reorderLevel ?? 0}
        />
      </Field>
      <Field label={f.supplier} htmlFor="supplier" error={e.supplier}>
        <SuggestInput id="supplier" name="supplier" options={suggestions.suppliers} defaultValue={fertilizer?.supplier ?? ""} />
      </Field>
      <Field label={f.notes} htmlFor="notes" error={e.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={fertilizer?.notes ?? ""} />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>{fertilizer ? t.common.actions.saveChanges : f.add}</SubmitButton>
      </div>
    </form>
  );
}

export function UsageForm({
  fertilizerId,
  unit,
  crops,
}: {
  fertilizerId: string;
  unit: string;
  crops: { id: string; label: string }[];
}) {
  const [state, formAction] = useActionState(recordUsage, initialActionState);
  const ref = useResetOnSuccess(state);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.fertilizers.form;
  const guard = useSinglishGuard();

  return (
    <form ref={ref} action={formAction} onSubmit={guard.onSubmit} className="grid gap-3">
      {guard.dialog}
      <input type="hidden" name="fertilizerId" value={fertilizerId} />
      <FormMessage state={state} />
      <Field label={f.crop} htmlFor="usage-crop" error={e.cropId}>
        <Select id="usage-crop" name="cropId" defaultValue="" required>
          <option value="" disabled>
            {f.selectCrop}
          </option>
          {crops.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={f.date} htmlFor="usage-date" error={e.date}>
          <Input id="usage-date" name="date" type="date" defaultValue={toDateInput(new Date())} required />
        </Field>
        <Field label={f.quantity(unit)} htmlFor="usage-qty" error={e.quantity}>
          <Input id="usage-qty" name="quantity" type="number" step="0.01" min={0} required />
        </Field>
      </div>
      <Field label={f.notes} htmlFor="usage-notes" error={e.notes}>
        <Input id="usage-notes" name="notes" />
      </Field>
      <SubmitButton variant="secondary">{f.recordUsage}</SubmitButton>
    </form>
  );
}

export function PurchaseForm({ fertilizerId, unit }: { fertilizerId: string; unit: string }) {
  const [state, formAction] = useActionState(recordPurchase, initialActionState);
  const ref = useResetOnSuccess(state);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.fertilizers.form;

  return (
    <form ref={ref} action={formAction} className="grid gap-3">
      <input type="hidden" name="fertilizerId" value={fertilizerId} />
      <FormMessage state={state} />
      <Field label={f.purchaseDate} htmlFor="purchase-date" error={e.date}>
        <Input id="purchase-date" name="date" type="date" defaultValue={toDateInput(new Date())} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={f.quantity(unit)} htmlFor="purchase-qty" error={e.quantity}>
          <Input id="purchase-qty" name="quantity" type="number" step="0.01" min={0} required />
        </Field>
        <Field label={f.totalCost} htmlFor="purchase-cost" error={e.totalCost}>
          <Input id="purchase-cost" name="totalCost" type="number" step="0.01" min={0} required />
        </Field>
      </div>
      <p className="text-xs text-gray-500">{f.costNote}</p>
      <SubmitButton variant="secondary">{f.addStock}</SubmitButton>
    </form>
  );
}
