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

export function CropForm({ crop }: { crop?: Crop }) {
  const [state, formAction] = useActionState(crop ? updateCrop : createCrop, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  const e = state.errors ?? {};
  const [repeated, setRepeated] = useState(crop ? crop.harvestIntervalDays != null : false);
  const [modeTouched, setModeTouched] = useState(Boolean(crop));
  const [plan, setPlan] = useState<string | null>(null);

  const field = (n: string) => formRef.current?.elements.namedItem(n) as HTMLInputElement | null;

  /** Fills empty fields from the vegetable catalogue (scientific name, dates, harvest type). */
  function autofill(keepMode = false) {
    const veg = findVegetable(field("name")?.value);
    if (!veg) return;
    const sci = field("scientificName");
    if (sci && !sci.value) sci.value = veg.scientificName;
    const planted = field("plantedDate")?.value;
    const expected = field("expectedHarvestDate");
    if (planted && expected && !expected.value) {
      expected.value = toDateInput(addDays(new Date(planted), veg.daysToHarvest));
    }
    if (!modeTouched && !keepMode) setRepeated(Boolean(veg.repeatEveryDays));
    const every = field("harvestIntervalDays");
    if (every && !every.value && veg.repeatEveryDays) every.value = String(veg.repeatEveryDays);
    const end = field("seasonEndDate");
    if (planted && end && !end.value) end.value = toDateInput(addDays(new Date(planted), DEFAULT_SEASON_DAYS));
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
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field label="Vegetable" htmlFor="name" error={e.name}>
        <Input
          id="name"
          name="name"
          list="vegetable-list"
          defaultValue={crop?.name}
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
          defaultValue={crop?.scientificName ?? ""}
          placeholder="e.g. Solanum lycopersicum"
          className="italic"
        />
      </Field>
      <Field label="Variety" htmlFor="variety" error={e.variety}>
        <Input id="variety" name="variety" defaultValue={crop?.variety ?? ""} />
      </Field>
      <Field label="Bed / section" htmlFor="bedLocation" error={e.bedLocation}>
        <Input id="bedLocation" name="bedLocation" defaultValue={crop?.bedLocation ?? ""} placeholder="e.g. Bed A" />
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
          defaultValue={toDateInput(crop?.plantedDate)}
          onChange={() => autofill()}
          required
        />
      </Field>
      <Field label="Expected harvest date" htmlFor="expectedHarvestDate" error={e.expectedHarvestDate}>
        <Input
          id="expectedHarvestDate"
          name="expectedHarvestDate"
          type="date"
          defaultValue={toDateInput(crop?.expectedHarvestDate)}
          required
        />
      </Field>
      <Field label="Number of plants" htmlFor="plantedQuantity" error={e.plantedQuantity}>
        <Input id="plantedQuantity" name="plantedQuantity" type="number" min={1} defaultValue={crop?.plantedQuantity} required />
      </Field>
      <Field label="Expected yield for the season (kg)" htmlFor="expectedYieldKg" error={e.expectedYieldKg}>
        <Input
          id="expectedYieldKg"
          name="expectedYieldKg"
          type="number"
          step="0.01"
          min={0}
          defaultValue={crop?.expectedYieldKg}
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
              defaultValue={crop?.harvestIntervalDays ?? ""}
              placeholder="e.g. 21"
            />
          </Field>
          <Field label="Season ends on" htmlFor="seasonEndDate" error={e.seasonEndDate}>
            <Input id="seasonEndDate" name="seasonEndDate" type="date" defaultValue={toDateInput(crop?.seasonEndDate)} />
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
