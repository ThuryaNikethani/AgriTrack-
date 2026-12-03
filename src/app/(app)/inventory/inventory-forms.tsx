"use client";

import { useActionState, useEffect, useRef } from "react";
import { createItem, recordMovement } from "./actions";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { toDateInput } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";
import { SuggestInput, type Suggestion } from "@/components/suggest-input";

export function ItemForm({
  suggestions = { names: [], units: [] },
}: {
  suggestions?: { names: Suggestion[]; units: Suggestion[] };
}) {
  const [state, formAction] = useActionState(createItem, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.inventory.form;
  const guard = useSinglishGuard();

  return (
    <form ref={ref} action={formAction} onSubmit={guard.onSubmit} className="grid gap-3">
      {guard.dialog}
      <FormMessage state={state} />
      <Field label={f.name} htmlFor="item-name" error={e.name}>
        <SuggestInput id="item-name" name="name" options={suggestions.names} placeholder={f.namePlaceholder} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={f.category} htmlFor="item-category" error={e.category}>
          <Select id="item-category" name="category" defaultValue="SEED">
            <option value="SEED">{f.categories.SEED}</option>
            <option value="SUPPLY">{f.categories.SUPPLY}</option>
            <option value="EQUIPMENT">{f.categories.EQUIPMENT}</option>
          </Select>
        </Field>
        <Field label={f.unit} htmlFor="item-unit" error={e.unit}>
          <SuggestInput
            id="item-unit"
            name="unit"
            options={suggestions.units}
            pickValue="value"
            placeholder={f.unitPlaceholder}
            data-no-translit
            required
          />
        </Field>
        <Field label={f.openingQty} htmlFor="item-qty" error={e.quantity}>
          <Input id="item-qty" name="quantity" type="number" step="0.01" min={0} defaultValue={0} />
        </Field>
        <Field label={f.reorderLevel} htmlFor="item-reorder" error={e.reorderLevel}>
          <Input id="item-reorder" name="reorderLevel" type="number" step="0.01" min={0} defaultValue={0} />
        </Field>
      </div>
      <Field label={f.notes} htmlFor="item-notes" error={e.notes}>
        <Input id="item-notes" name="notes" />
      </Field>
      <SubmitButton>{f.add}</SubmitButton>
    </form>
  );
}

export function MovementForm({ items }: { items: { id: string; label: string }[] }) {
  const [state, formAction] = useActionState(recordMovement, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.inventory.form;
  const guard = useSinglishGuard();

  return (
    <form ref={ref} action={formAction} onSubmit={guard.onSubmit} className="grid gap-3">
      {guard.dialog}
      <FormMessage state={state} />
      <Field label={f.item} htmlFor="mv-item" error={e.itemId}>
        <Select id="mv-item" name="itemId" defaultValue="" required>
          <option value="" disabled>
            {f.selectItem}
          </option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={f.movement} htmlFor="mv-type" error={e.type}>
          <Select id="mv-type" name="type" defaultValue="OUT">
            <option value="OUT">{f.out}</option>
            <option value="IN">{f.in}</option>
          </Select>
        </Field>
        <Field label={f.quantity} htmlFor="mv-qty" error={e.quantity}>
          <Input id="mv-qty" name="quantity" type="number" step="0.01" min={0} required />
        </Field>
      </div>
      <Field label={f.date} htmlFor="mv-date" error={e.date}>
        <Input id="mv-date" name="date" type="date" defaultValue={toDateInput(new Date())} required />
      </Field>
      <Field label={f.note} htmlFor="mv-note" error={e.note}>
        <Input id="mv-note" name="note" />
      </Field>
      <SubmitButton variant="secondary">{f.update}</SubmitButton>
    </form>
  );
}
