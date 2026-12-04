"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createBatch, updateBatch } from "./actions";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { buttonVariants } from "@/components/ui/button";
import { toDateInput } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { useSinglishGuard } from "@/components/singlish-guard";
import { usePinGate } from "@/components/pin-gate";

type BatchValues = { id?: string; name: string; startDate: Date; endDate: Date | null; notes?: string | null };

export function BatchForm({ batch, defaults }: { batch?: BatchValues; defaults?: BatchValues }) {
  const [state, formAction] = useActionState(batch ? updateBatch : createBatch, initialActionState);
  const e = state.errors ?? {};
  const t = useT();
  const f = t.batches.form;
  const guard = useSinglishGuard();
  const pin = usePinGate(batch?.id ? { entity: "batch", id: batch.id } : undefined);
  const v = batch ?? defaults;

  return (
    <form action={formAction} onSubmit={(ev) => pin.onSubmit(ev) && guard.onSubmit(ev)} className="grid gap-4 sm:grid-cols-2">
      {guard.dialog}
        {pin.dialog}
      {batch?.id && <input type="hidden" name="id" value={batch.id} />}
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label={f.name} htmlFor="name" error={e.name} className="sm:col-span-2">
        <Input id="name" name="name" defaultValue={v?.name} placeholder={f.namePlaceholder} required />
      </Field>
      <Field label={f.startDate} htmlFor="startDate" error={e.startDate}>
        <Input id="startDate" name="startDate" type="date" defaultValue={toDateInput(v?.startDate)} required />
      </Field>
      <Field label={f.endDate} htmlFor="endDate" error={e.endDate}>
        <Input id="endDate" name="endDate" type="date" defaultValue={toDateInput(v?.endDate)} />
      </Field>
      <Field label={f.notes} htmlFor="notes" error={e.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={v?.notes ?? ""} placeholder={f.notesPlaceholder} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{batch ? t.common.actions.saveChanges : f.create}</SubmitButton>
        <Link href={batch?.id ? `/batches/${batch.id}` : "/batches"} className={buttonVariants({ variant: "outline" })}>
          {t.common.actions.cancel}
        </Link>
      </div>
    </form>
  );
}
