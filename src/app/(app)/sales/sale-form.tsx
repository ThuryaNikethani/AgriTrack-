"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { CustomerType } from "@prisma/client";
import { createSale } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { toDateInput } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";

type CropOption = { id: string; label: string; availableKg: number };
export type HarvestOption = { id: string; cropId: string; date: string; availableKg: number };
export type CustomerOption = { id: string; name: string; type: CustomerType; phone: string | null };

const NEW_CUSTOMER = "new";
const METHODS = ["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"] as const;

export function SaleForm({
  crops,
  harvests = [],
  customers = [],
  defaultCropId,
  defaultHarvestId,
}: {
  crops: CropOption[];
  harvests?: HarvestOption[];
  customers?: CustomerOption[];
  defaultCropId?: string;
  defaultHarvestId?: string;
}) {
  const [state, formAction] = useActionState(createSale, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  const t = useT();
  const f = t.sales.form;
  const c = t.customers.sale;
  const guard = useSinglishGuard();

  const [cropId, setCropId] = useState(defaultCropId ?? "");
  const [harvestId, setHarvestId] = useState(defaultHarvestId ?? "");
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? NEW_CUSTOMER);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<"KG" | "G">("KG");
  const [price, setPrice] = useState("");
  const [paid, setPaid] = useState<string | null>(null); // null = follows the total

  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setQuantity("");
      setPrice("");
      setPaid(null);
      setHarvestId("");
    }
  }, [state]);

  const e = state.errors ?? {};
  const qtyKg = (Number(quantity) || 0) / (unit === "G" ? 1000 : 1);
  const total = Math.round(qtyKg * (Number(price) || 0) * 100) / 100;
  const selectedCrop = crops.find((x) => x.id === cropId);
  const cropHarvests = harvests.filter((h) => h.cropId === cropId && h.availableKg > 0);
  const selectedHarvest = cropHarvests.find((h) => h.id === harvestId);
  const limitKg = selectedHarvest ? selectedHarvest.availableKg : selectedCrop?.availableKg;
  const isNew = customerId === NEW_CUSTOMER;

  return (
    <form ref={ref} action={formAction} onSubmit={guard.onSubmit} className="grid gap-3">
      {guard.dialog}
      <FormMessage state={state} />

      <Field label={c.customer} htmlFor="sale-customer" error={e.customerId}>
        <Select id="sale-customer" name="customerId" value={customerId} onChange={(ev) => setCustomerId(ev.target.value)}>
          {customers.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
              {x.type !== "EXTERNAL" ? ` (${t.common.customerTypeShort[x.type]})` : x.phone ? ` - ${x.phone}` : ""}
            </option>
          ))}
          <option value={NEW_CUSTOMER}>{c.newCustomer}</option>
        </Select>
      </Field>
      {isNew && (
        <div className="grid gap-3 rounded-xl border border-gold-200 bg-gold-50/60 p-3">
          <Field label={c.newName} htmlFor="sale-new-name" error={e.newCustomerName}>
            <Input id="sale-new-name" name="newCustomerName" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={c.newPhone} htmlFor="sale-new-phone">
              <Input id="sale-new-phone" name="newCustomerPhone" type="tel" data-no-translit />
            </Field>
            <Field label={c.newType} htmlFor="sale-new-type">
              <Select id="sale-new-type" name="newCustomerType" defaultValue="EXTERNAL">
                <option value="EXTERNAL">{t.common.customerType.EXTERNAL}</option>
                <option value="VILLA">{t.common.customerType.VILLA}</option>
                <option value="TEA_FACTORY">{t.common.customerType.TEA_FACTORY}</option>
              </Select>
            </Field>
          </div>
        </div>
      )}

      <Field label={f.crop} htmlFor="sale-crop" error={e.cropId}>
        <Select
          id="sale-crop"
          name="cropId"
          value={cropId}
          onChange={(ev) => {
            setCropId(ev.target.value);
            setHarvestId("");
          }}
          required
        >
          <option value="" disabled>
            {f.selectCrop}
          </option>
          {crops.map((x) => (
            <option key={x.id} value={x.id} disabled={x.availableKg <= 0}>
              {f.available(x.label, t.fmt.number(x.availableKg, 3))}
            </option>
          ))}
        </Select>
      </Field>
      {cropHarvests.length > 0 && (
        <Field label={c.harvest} htmlFor="sale-harvest" error={e.harvestId}>
          <Select id="sale-harvest" name="harvestId" value={harvestId} onChange={(ev) => setHarvestId(ev.target.value)}>
            <option value="">{c.anyHarvest}</option>
            {cropHarvests.map((h) => (
              <option key={h.id} value={h.id}>
                {c.harvestOption(t.fmt.date(h.date), t.fmt.number(h.availableKg, 3))}
              </option>
            ))}
          </Select>
        </Field>
      )}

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
          <Select id="sale-unit" name="quantityUnit" value={unit} onChange={(ev) => setUnit(ev.target.value as "KG" | "G")}>
            <option value="KG">kg</option>
            <option value="G">g</option>
          </Select>
        </Field>
      </div>
      {limitKg !== undefined && qtyKg > limitKg && (
        <p className="text-xs text-red-600">{f.onlyAvailable(t.fmt.number(limitKg, 3))}</p>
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

      <div className="grid grid-cols-2 gap-3">
        <Field label={c.paidNow} htmlFor="sale-paid" error={e.paidNow}>
          <Input
            id="sale-paid"
            name="paidNow"
            type="number"
            step="0.01"
            min={0}
            value={paid ?? String(total || "")}
            onChange={(ev) => setPaid(ev.target.value)}
          />
        </Field>
        <Field label={c.payMethod} htmlFor="sale-method">
          <Select id="sale-method" name="paymentMethod" defaultValue="CASH">
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {t.customers.methods[m]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <p className="-mt-1 text-xs text-gray-500">{c.paidNowHint}</p>

      <Field label={f.notes} htmlFor="sale-notes" error={e.notes}>
        <Textarea id="sale-notes" name="notes" />
      </Field>
      <SubmitButton>{f.record}</SubmitButton>
    </form>
  );
}
