"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createSale } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { toDateInput } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";
import { SuggestInput, type Suggestion } from "@/components/suggest-input";

type CropOption = { id: string; label: string; availableKg: number };

export function SaleForm({ crops, customers = [] }: { crops: CropOption[]; customers?: Suggestion[] }) {
  const [state, formAction] = useActionState(createSale, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<"KG" | "G">("KG");
  const [price, setPrice] = useState("");
  const [cropId, setCropId] = useState("");
  const t = useT();
  const f = t.sales.form;
  const guard = useSinglishGuard();

  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setQuantity("");
      setPrice("");
      setCropId("");
    }
  }, [state]);

  const e = state.errors ?? {};
  const qtyKg = (Number(quantity) || 0) / (unit === "G" ? 1000 : 1);
  const total = qtyKg * (Number(price) || 0);
  const selected = crops.find((c) => c.id === cropId);

  return (
    <form ref={ref} action={formAction} onSubmit={guard.onSubmit} className="grid gap-3">
      {guard.dialog}
      <FormMessage state={state} />
      <Field label={f.crop} htmlFor="sale-crop" error={e.cropId}>
        <Select id="sale-crop" name="cropId" value={cropId} onChange={(ev) => setCropId(ev.target.value)} required>
          <option value="" disabled>
            {f.selectCrop}
          </option>
          {crops.map((c) => (
            <option key={c.id} value={c.id} disabled={c.availableKg <= 0}>
              {f.available(c.label, t.fmt.number(c.availableKg, 3))}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={f.date} htmlFor="sale-date" error={e.saleDate}>
        <Input id="sale-date" name="saleDate" type="date" defaultValue={toDateInput(new Date())} required />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label={f.quantity} htmlFor="sale-qty" error={e.quantity} className="col-span-2">
          <Input
            id="sale-qty"
            name="quantity"
            type="number"
            step="0.001"
            min={0}
            value={quantity}
            onChange={(ev) => setQuantity(ev.target.value)}
            required
          />
        </Field>
        <Field label={f.unit} htmlFor="sale-unit">
          <Select
            id="sale-unit"
            name="quantityUnit"
            value={unit}
            onChange={(ev) => setUnit(ev.target.value as "KG" | "G")}
          >
            <option value="KG">kg</option>
            <option value="G">g</option>
          </Select>
        </Field>
      </div>
      {selected && qtyKg > selected.availableKg && (
        <p className="text-xs text-red-600">{f.onlyAvailable(t.fmt.number(selected.availableKg, 3))}</p>
      )}
      <Field label={f.unitPrice} htmlFor="sale-price" error={e.unitPrice}>
        <Input
          id="sale-price"
          name="unitPrice"
          type="number"
          step="0.01"
          min={0}
          value={price}
          onChange={(ev) => setPrice(ev.target.value)}
          required
        />
      </Field>
      <div className="rounded-md bg-green-50 px-3 py-2 text-sm">
        {f.total}: <strong>{t.fmt.currency(total)}</strong>
      </div>
      <Field label={f.soldTo} htmlFor="sale-customer" error={e.customerType}>
        <Select id="sale-customer" name="customerType" defaultValue="VILLA">
          <option value="VILLA">{t.common.customerType.VILLA}</option>
          <option value="TEA_FACTORY">{t.common.customerType.TEA_FACTORY}</option>
          <option value="EXTERNAL">{t.common.customerType.EXTERNAL}</option>
        </Select>
      </Field>
      <Field label={f.customerName} htmlFor="sale-name" error={e.customerName}>
        <SuggestInput id="sale-name" name="customerName" options={customers} />
      </Field>
      <Field label={f.notes} htmlFor="sale-notes" error={e.notes}>
        <Textarea id="sale-notes" name="notes" />
      </Field>
      <SubmitButton>{f.record}</SubmitButton>
    </form>
  );
}
