"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createHarvest, recordHarvest } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { buttonVariants } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";
import { usePinGate } from "@/components/pin-gate";
import { PhotoPicker } from "@/components/photo-picker";
import { MAX_PHOTOS_PER_HARVEST } from "@/lib/harvest-photo-limits";

type CropOption = { id: string; label: string };

export function ScheduleHarvestForm({ crops, defaultCropId }: { crops: CropOption[]; defaultCropId?: string }) {
  const [state, formAction] = useActionState(createHarvest, initialActionState);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.harvests.form;
  const guard = useSinglishGuard();

  return (
    <form action={formAction} onSubmit={guard.onSubmit} className="grid gap-4 sm:grid-cols-2">
      {guard.dialog}
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label={f.crop} htmlFor="cropId" error={e.cropId} className="sm:col-span-2">
        <Select id="cropId" name="cropId" defaultValue={defaultCropId ?? ""} required>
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
      <Field label={f.scheduledDate} htmlFor="scheduledDate" error={e.scheduledDate}>
        <Input id="scheduledDate" name="scheduledDate" type="date" required />
      </Field>
      <Field label={f.expectedQty} htmlFor="expectedQuantityKg" error={e.expectedQuantityKg}>
        <Input id="expectedQuantityKg" name="expectedQuantityKg" type="number" step="0.01" min={0} required />
      </Field>
      <p className="text-sm text-gray-500 sm:col-span-2">
        {f.alreadyHarvested}
      </p>
      <Field label={f.actualDate} htmlFor="actualDate" error={e.actualDate}>
        <Input id="actualDate" name="actualDate" type="date" />
      </Field>
      <Field label={f.actualQty} htmlFor="actualQuantityKg" error={e.actualQuantityKg}>
        <Input id="actualQuantityKg" name="actualQuantityKg" type="number" step="0.01" min={0} />
      </Field>
      <Field label={f.notes} htmlFor="notes" error={e.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" />
      </Field>
      <div className="sm:col-span-2">
        <p className="mb-2 text-[14px] font-semibold text-gray-700">{t.harvests.photos.label}</p>
        <PhotoPicker max={MAX_PHOTOS_PER_HARVEST} error={e.photos} />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{f.save}</SubmitButton>
        <Link href="/harvests" className={buttonVariants({ variant: "outline" })}>
          {t.common.actions.cancel}
        </Link>
      </div>
    </form>
  );
}

export function RecordHarvestForm({
  harvestId,
  defaultDate,
  defaultQuantity,
  defaultNotes,
  photoCount = 0,
}: {
  harvestId: string;
  defaultDate: string;
  defaultQuantity?: number;
  defaultNotes?: string;
  /** Photos this harvest already has. */
  photoCount?: number;
}) {
  const [state, formAction] = useActionState(recordHarvest, initialActionState);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.harvests.form;
  const guard = useSinglishGuard();
  const pin = usePinGate(defaultQuantity !== undefined ? { entity: "harvest", id: harvestId } : undefined);

  return (
    <form action={formAction} onSubmit={(ev) => pin.onSubmit(ev) && guard.onSubmit(ev)} className="grid gap-4 sm:grid-cols-2">
      {guard.dialog}
        {pin.dialog}
      <input type="hidden" name="id" value={harvestId} />
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label={f.harvestedOn} htmlFor="actualDate" error={e.actualDate}>
        <Input id="actualDate" name="actualDate" type="date" defaultValue={defaultDate} required />
      </Field>
      <Field label={f.quantityHarvested} htmlFor="actualQuantityKg" error={e.actualQuantityKg}>
        <Input
          id="actualQuantityKg"
          name="actualQuantityKg"
          type="number"
          step="0.01"
          min={0}
          defaultValue={defaultQuantity}
          required
        />
      </Field>
      <Field label={f.notes} htmlFor="notes" error={e.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={defaultNotes} />
      </Field>
      {photoCount < MAX_PHOTOS_PER_HARVEST && (
        <div className="sm:col-span-2">
          <p className="mb-2 text-[14px] font-semibold text-gray-700">{t.harvests.photos.add}</p>
          <PhotoPicker max={MAX_PHOTOS_PER_HARVEST - photoCount} error={e.photos} />
        </div>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{f.record}</SubmitButton>
        <Link href="/harvests" className={buttonVariants({ variant: "outline" })}>
          {t.common.actions.cancel}
        </Link>
      </div>
    </form>
  );
}
