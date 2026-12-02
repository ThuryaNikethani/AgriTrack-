"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createBatch, updateBatch } from "./actions";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { buttonVariants } from "@/components/ui/button";
import { toDateInput } from "@/lib/utils";

type BatchValues = { id?: string; name: string; startDate: Date; endDate: Date | null; notes?: string | null };

export function BatchForm({ batch, defaults }: { batch?: BatchValues; defaults?: BatchValues }) {
  const [state, formAction] = useActionState(batch ? updateBatch : createBatch, initialActionState);
  const e = state.errors ?? {};
  const v = batch ?? defaults;

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      {batch?.id && <input type="hidden" name="id" value={batch.id} />}
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label="Batch name" htmlFor="name" error={e.name} className="sm:col-span-2">
        <Input id="name" name="name" defaultValue={v?.name} placeholder="e.g. Batch 2 - Mar 2027" required />
      </Field>
      <Field label="Started on" htmlFor="startDate" error={e.startDate}>
        <Input id="startDate" name="startDate" type="date" defaultValue={toDateInput(v?.startDate)} required />
      </Field>
      <Field label="Ends on (expected)" htmlFor="endDate" error={e.endDate}>
        <Input id="endDate" name="endDate" type="date" defaultValue={toDateInput(v?.endDate)} />
      </Field>
      <Field label="Notes" htmlFor="notes" error={e.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={v?.notes ?? ""} placeholder="e.g. Seedlings from ..." />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{batch ? "Save changes" : "Create batch"}</SubmitButton>
        <Link href={batch?.id ? `/batches/${batch.id}` : "/batches"} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
