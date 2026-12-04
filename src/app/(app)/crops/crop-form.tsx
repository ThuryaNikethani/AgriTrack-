"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import type { Crop } from "@prisma/client";
import { createCrop, updateCrop } from "./actions";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { buttonVariants } from "@/components/ui/button";
import { addDays, toDateInput } from "@/lib/utils";
import { useT } from "@/i18n/client";
import { expectedKgPerHarvest, plannedHarvestCount } from "@/lib/harvest";
import { DEFAULT_SEASON_DAYS, cropName, findVegetable } from "@/lib/vegetables";
import { SuggestInput, type Suggestion } from "@/components/suggest-input";
import { useSinglishGuard } from "@/components/singlish-guard";
import { usePinGate } from "@/components/pin-gate";

const statuses = ["GROWING", "HARVESTING", "COMPLETED", "FAILED"] as const;

/** Pre-filled values for a new season that follows an earlier crop cycle. */
export type NewSeasonTemplate = {
  previousCropId: string;
  previousLabel: string;
  values: Partial<Crop>;
};

export type BatchOption = { id: string; label: string };

/** Type-ahead lists for the crop form (see lib/suggestions). */
export type CropFormSuggestions = { vegetables: Suggestion[]; varieties: Suggestion[]; beds: Suggestion[] };

/** Select value that creates the next batch when the crop is saved (see crops/actions). */
const NEW_BATCH = "new";

export function CropForm({
  crop,
  template,
  batches = [],
  defaultBatchId,
  suggestions = { vegetables: [], varieties: [], beds: [] },
}: {
  crop?: Crop;
  template?: NewSeasonTemplate;
  batches?: BatchOption[];
  /** Pre-selected batch for a new crop ("new" = create the next batch). */
  defaultBatchId?: string;
  suggestions?: CropFormSuggestions;
}) {
  const [state, formAction] = useActionState(crop ? updateCrop : createCrop, initialActionState);
  const t = useT();
  const f = t.crops.form;
  const guard = useSinglishGuard();
  const pin = usePinGate(crop ? { entity: "crop", id: crop.id } : undefined);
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
    setPlan(f.preview(n, t.fmt.kg(expectedKgPerHarvest(p))));
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={(ev) => pin.onSubmit(ev) && guard.onSubmit(ev)} onChange={updatePlan} className="grid gap-4 sm:grid-cols-2">
      {guard.dialog}
        {pin.dialog}
      {crop && <input type="hidden" name="id" value={crop.id} />}
      {template && (
        <div className="rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm sm:col-span-2">
          <input type="hidden" name="previousCropId" value={template.previousCropId} />
          <p className="font-semibold text-green-900">{f.seasonAfter(template.previousLabel)}</p>
          <p className="mt-1 text-gray-600">{f.seasonCopied}</p>
          <label className="mt-3 flex items-center gap-2 font-medium text-gray-800">
            <input type="checkbox" name="completePrevious" value="on" defaultChecked className="h-4 w-4 accent-green-700" />
            {f.markCompleted(template.previousLabel)}
          </label>
        </div>
      )}
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label={f.batch} htmlFor="batchId" error={e.batchId} className="sm:col-span-2">
        <Select id="batchId" name="batchId" defaultValue={crop ? (crop.batchId ?? "") : (defaultBatchId ?? batches[0]?.id ?? NEW_BATCH)}>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
          <option value={NEW_BATCH}>{f.newBatch}</option>
          <option value="">{f.noBatch}</option>
        </Select>
      </Field>
      <Field label={f.vegetable} htmlFor="name" error={e.name}>
        <SuggestInput
          id="name"
          name="name"
          options={suggestions.vegetables}
          defaultValue={d?.name ? cropName(d.name, t.locale) : undefined}
          placeholder={f.vegetablePlaceholder}
          onChange={() => autofill()}
          onPick={() => autofill()}
          onBlur={() => autofill()}
          required
        />
      </Field>
      <Field label={f.scientificName} htmlFor="scientificName" error={e.scientificName}>
        <Input
          id="scientificName"
          name="scientificName"
          defaultValue={d?.scientificName ?? ""}
          placeholder={f.scientificPlaceholder}
          data-no-translit
          className="italic"
        />
      </Field>
      <Field label={f.variety} htmlFor="variety" error={e.variety}>
        <SuggestInput id="variety" name="variety" options={suggestions.varieties} defaultValue={d?.variety ?? ""} />
      </Field>
      <Field label={f.bed} htmlFor="bedLocation" error={e.bedLocation}>
        <SuggestInput
          id="bedLocation"
          name="bedLocation"
          options={suggestions.beds}
          defaultValue={d?.bedLocation ?? ""}
          placeholder={f.bedPlaceholder}
        />
      </Field>
      <Field label={f.status} htmlFor="status" error={e.status}>
        <Select id="status" name="status" defaultValue={crop?.status ?? "GROWING"}>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {t.common.cropStatus[s]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={f.plantedDate} htmlFor="plantedDate" error={e.plantedDate}>
        <Input
          id="plantedDate"
          name="plantedDate"
          type="date"
          defaultValue={toDateInput(d?.plantedDate)}
          onChange={() => autofill()}
          required
        />
      </Field>
      <Field label={f.expectedHarvestDate} htmlFor="expectedHarvestDate" error={e.expectedHarvestDate}>
        <Input
          id="expectedHarvestDate"
          name="expectedHarvestDate"
          type="date"
          defaultValue={toDateInput(d?.expectedHarvestDate)}
          required
        />
      </Field>
      <Field label={f.plants} htmlFor="plantedQuantity" error={e.plantedQuantity}>
        <Input id="plantedQuantity" name="plantedQuantity" type="number" min={1} defaultValue={d?.plantedQuantity} required />
      </Field>
      <Field label={f.expectedYield} htmlFor="expectedYieldKg" error={e.expectedYieldKg}>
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
        <legend className="px-1 text-sm font-semibold text-green-800">{f.harvesting}</legend>
        <input type="hidden" name="harvestMode" value={repeated ? "REPEATED" : "SINGLE"} />
        <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
          {[
            { value: false, title: f.single, hint: f.singleHint },
            { value: true, title: f.repeated, hint: f.repeatedHint },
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
          <Field label={f.every} htmlFor="harvestIntervalDays" error={e.harvestIntervalDays}>
            <Input
              id="harvestIntervalDays"
              name="harvestIntervalDays"
              type="number"
              min={1}
              max={365}
              defaultValue={d?.harvestIntervalDays ?? ""}
              placeholder={f.everyPlaceholder}
            />
          </Field>
          <Field label={f.seasonEnds} htmlFor="seasonEndDate" error={e.seasonEndDate}>
            <Input id="seasonEndDate" name="seasonEndDate" type="date" defaultValue={toDateInput(d?.seasonEndDate)} />
          </Field>
          <p className="text-sm text-gray-600 sm:col-span-2">
            {f.repeatNote}
            {plan && <strong className="mt-1 block text-green-800">{plan}</strong>}
          </p>
        </div>
      </fieldset>
      <Field label={f.notes} htmlFor="notes" error={e.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={crop?.notes ?? ""} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{crop ? t.common.actions.saveChanges : f.add}</SubmitButton>
        <Link href={crop ? `/crops/${crop.id}` : "/crops"} className={buttonVariants({ variant: "outline" })}>
          {t.common.actions.cancel}
        </Link>
      </div>
    </form>
  );
}
