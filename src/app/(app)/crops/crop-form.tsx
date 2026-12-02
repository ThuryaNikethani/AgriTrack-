"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import type { Crop } from "@prisma/client";
import { createCrop, updateCrop } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { buttonVariants } from "@/components/ui/button";
import { addDays, formatKg, toDateInput } from "@/lib/utils";
import { expectedKgPerHarvest, plannedHarvestCount } from "@/lib/harvest";
import { DEFAULT_SEASON_DAYS, VEGETABLES, findVegetable, vegetableLabel } from "@/lib/vegetables";

const statuses = ["GROWING", "HARVESTING", "COMPLETED", "FAILED"] as const;

/** Pre-filled values for a new season that follows an earlier crop cycle. */
export type NewSeasonTemplate = {
  previousCropId: string;
  previousLabel: string;
  values: Partial<Crop>;
};

export type BatchOption = { id: string; label: string };

/** Select value that creates the next batch when the crop is saved (see crops/actions). */
const NEW_BATCH = "new";

export function CropForm({
  crop,
  template,
  batches = [],
  defaultBatchId,
}: {
  crop?: Crop;
  template?: NewSeasonTemplate;
  batches?: BatchOption[];
  /** Pre-selected batch for a new crop ("new" = create the next batch). */
  defaultBatchId?: string;
}) {
  const [state, formAction] = useActionState(crop ? updateCrop : createCrop, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  const e = state.errors ?? {};
  const d: Partial<Crop> | undefined = crop ?? template?.values;
  const [repeated, setRepeated] = useState(d?.harvestIntervalDays != null);
  const [modeTouched, setModeTouched] = useState(Boolean(crop || template));
  const [plan, setPlan] = useState<string | null>(null);

  const field = (n: string) => formRef.current?.elements.namedItem(n) as HTMLInputElement | null;

  // Vegetable the catalogue values were last taken from. For a new crop, choosing a
  // different vegetable (e.g. rotating a bed) replaces those values.
  const filledFrom = useRef(findVegetable(d?.name)?.name);

  /** Fills fields from the vegetable catalogue (scientific name, dates, harvest type). */
  function autofill(keepMode = false) {
    const veg = findVegetable(field("name")?.value);
    if (!veg) return;
    const switched = !crop && filledFrom.current !== veg.name;
    filledFrom.current = veg.name;
    const fill = (name: string, value: string | undefined) => {
      const input = field(name);
      if (input && value !== undefined && (switched || !input.value)) input.value = value;
    };
    const planted = field("plantedDate")?.value;
    fill("scientificName", veg.scientificName);
    if (planted) fill("expectedHarvestDate", toDateInput(addDays(new Date(planted), veg.daysToHarvest)));
    if (veg.repeatEveryDays) fill("harvestIntervalDays", String(veg.repeatEveryDays));
    if (planted) {
      const end = field("seasonEndDate");
      if (end && !end.value) end.value = toDateInput(addDays(new Date(planted), DEFAULT_SEASON_DAYS));
    }
    if ((switched || !modeTouched) && !keepMode) setRepeated(Boolean(veg.repeatEveryDays));
    updatePlan();
  }

  /** Live preview: "About 12 harvests · 2.5 kg each". */
  function updatePlan() {
    const first = field("expectedHarvestDate")?.value;
    const end = field("seasonEndDate")?.value;
    const every = Number(field("harvestIntervalDays")?.value);
    const yieldKg = Number(field("expectedYieldKg")?.value);
    if (!first || !end || !every || !yieldKg) return setPlan(null);
    const p = {
      expectedHarvestDate: new Date(first),
      seasonEndDate: new Date(end),
      harvestIntervalDays: every,
      expectedYieldKg: yieldKg,
    };
    const n = plannedHarvestCount(p);
    setPlan(`About ${n} harvest${n === 1 ? "" : "s"} this season · ${formatKg(expectedKgPerHarvest(p))} each`);
  }

  return (
    <form ref={formRef} action={formAction} onChange={updatePlan} className="grid gap-4 sm:grid-cols-2">
      {crop && <input type="hidden" name="id" value={crop.id} />}
      {template && (
        <div className="rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm sm:col-span-2">
          <input type="hidden" name="previousCropId" value={template.previousCropId} />
          <p className="font-semibold text-green-900">New season after {template.previousLabel}</p>
          <p className="mt-1 text-gray-600">
            Details are copied from the last cycle. Change the vegetable if you are rotating crops in this bed.
          </p>
          <label className="mt-3 flex items-center gap-2 font-medium text-gray-800">
            <input type="checkbox" name="completePrevious" value="on" defaultChecked className="h-4 w-4 accent-green-700" />
            Mark {template.previousLabel} as completed
          </label>
        </div>
      )}
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label="Batch" htmlFor="batchId" error={e.batchId} className="sm:col-span-2">
        <Select id="batchId" name="batchId" defaultValue={crop ? (crop.batchId ?? "") : (defaultBatchId ?? batches[0]?.id ?? NEW_BATCH)}>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
          <option value={NEW_BATCH}>+ Start a new batch (named automatically)</option>
          <option value="">No batch</option>
        </Select>
      </Field>
      <Field label="Vegetable" htmlFor="name" error={e.name}>
        <Input
          id="name"
          name="name"
          list="vegetable-list"
          defaultValue={d?.name}
          placeholder="Choose or type, e.g. Tomato"
          onChange={() => autofill()}
          onBlur={() => autofill()}
          required
        />
        <datalist id="vegetable-list">
          {VEGETABLES.map((v) => (
            <option key={v.name} value={v.name} label={vegetableLabel(v)} />
          ))}
        </datalist>
      </Field>
      <Field label="Scientific name" htmlFor="scientificName" error={e.scientificName}>
        <Input
          id="scientificName"
          name="scientificName"
          defaultValue={d?.scientificName ?? ""}
          placeholder="e.g. Solanum lycopersicum"
          className="italic"
        />
      </Field>
      <Field label="Variety" htmlFor="variety" error={e.variety}>
        <Input id="variety" name="variety" defaultValue={d?.variety ?? ""} />
      </Field>
      <Field label="Bed / section" htmlFor="bedLocation" error={e.bedLocation}>
        <Input id="bedLocation" name="bedLocation" defaultValue={d?.bedLocation ?? ""} placeholder="e.g. Bed A" />
      </Field>
      <Field label="Status" htmlFor="status" error={e.status}>
        <Select id="status" name="status" defaultValue={crop?.status ?? "GROWING"}>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0) + s.slice(1).toLowerCase()}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Planted date" htmlFor="plantedDate" error={e.plantedDate}>
        <Input
          id="plantedDate"
          name="plantedDate"
          type="date"
          defaultValue={toDateInput(d?.plantedDate)}
          onChange={() => autofill()}
          required
        />
      </Field>
      <Field label="Expected harvest date" htmlFor="expectedHarvestDate" error={e.expectedHarvestDate}>
        <Input
          id="expectedHarvestDate"
          name="expectedHarvestDate"
          type="date"
          defaultValue={toDateInput(d?.expectedHarvestDate)}
          required
        />
      </Field>
      <Field label="Number of plants" htmlFor="plantedQuantity" error={e.plantedQuantity}>
        <Input id="plantedQuantity" name="plantedQuantity" type="number" min={1} defaultValue={d?.plantedQuantity} required />
      </Field>
      <Field label="Expected yield for the season (kg)" htmlFor="expectedYieldKg" error={e.expectedYieldKg}>
        <Input
          id="expectedYieldKg"
          name="expectedYieldKg"
          type="number"
          step="0.01"
          min={0}
          defaultValue={d?.expectedYieldKg}
          required
        />
      </Field>
      <fieldset className="grid gap-4 rounded-2xl border border-green-100 bg-green-50/50 p-4 sm:col-span-2 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold text-green-800">Harvesting</legend>
        <input type="hidden" name="harvestMode" value={repeated ? "REPEATED" : "SINGLE"} />
        <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
          {[
            { value: false, title: "Single harvest", hint: "Harvested once, e.g. cabbage, carrot, radish" },
            { value: true, title: "Repeated harvests", hint: "Picked or cut again and again, e.g. spring onion, tomato" },
          ].map((o) => (
            <label
              key={o.title}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 transition ${
                repeated === o.value ? "border-green-500 ring-2 ring-green-500/20" : "border-gray-200 hover:border-green-300"
              }`}
            >
              <input
                type="radio"
                name="harvestModeChoice"
                className="mt-1 accent-green-700"
                checked={repeated === o.value}
                onChange={() => {
                  setRepeated(o.value);
                  setModeTouched(true);
                  if (o.value) autofill(true);
                }}
              />
              <span>
                <span className="block font-semibold text-gray-900">{o.title}</span>
                <span className="block text-sm text-gray-500">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
        <div className={repeated ? "contents" : "hidden"}>
          <Field label="Harvest every (days)" htmlFor="harvestIntervalDays" error={e.harvestIntervalDays}>
            <Input
              id="harvestIntervalDays"
              name="harvestIntervalDays"
              type="number"
              min={1}
              max={365}
              defaultValue={d?.harvestIntervalDays ?? ""}
              placeholder="e.g. 21"
            />
          </Field>
          <Field label="Season ends on" htmlFor="seasonEndDate" error={e.seasonEndDate}>
            <Input id="seasonEndDate" name="seasonEndDate" type="date" defaultValue={toDateInput(d?.seasonEndDate)} />
          </Field>
          <p className="text-sm text-gray-600 sm:col-span-2">
            When a harvest is recorded, the next one is scheduled automatically until the season ends.
            {plan && <strong className="mt-1 block text-green-800">{plan}</strong>}
          </p>
        </div>
      </fieldset>
      <Field label="Notes" htmlFor="notes" error={e.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={crop?.notes ?? ""} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{crop ? "Save changes" : "Add crop"}</SubmitButton>
        <Link href={crop ? `/crops/${crop.id}` : "/crops"} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
