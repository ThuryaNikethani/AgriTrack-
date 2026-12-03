"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { parseForm, zDate, zOptionalDate, zOptionalText } from "@/lib/forms";
import type { ActionState } from "@/components/form-helpers";

const batchSchema = z
  .object({
    name: z.string({ required_error: "Name is required" }).min(1).max(100),
    startDate: zDate,
    endDate: zOptionalDate,
    notes: zOptionalText,
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: "End date must be after the start date",
    path: ["endDate"],
  });

function revalidateBatches(id?: string) {
  revalidatePath("/batches");
  if (id) revalidatePath(`/batches/${id}`);
  revalidatePath("/crops", "layout");
}

export async function createBatch(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = await parseForm(batchSchema, formData);
  if (!parsed.success) return parsed.state;

  const batch = await prisma.batch.create({ data: { ...parsed.data, endDate: parsed.data.endDate ?? null } });
  revalidateBatches();
  redirect(`/batches/${batch.id}`);
}

export async function updateBatch(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const parsed = await parseForm(batchSchema, formData);
  if (!parsed.success) return parsed.state;

  await prisma.batch.update({ where: { id }, data: { ...parsed.data, endDate: parsed.data.endDate ?? null } });
  revalidateBatches(id);
  redirect(`/batches/${id}`);
}

/** Deletes only the batch. Its crops (and their harvests, sales, ...) are kept, without a batch. */
export async function deleteBatch(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  await prisma.batch.delete({ where: { id } });
  revalidateBatches();
  redirect("/batches");
}
