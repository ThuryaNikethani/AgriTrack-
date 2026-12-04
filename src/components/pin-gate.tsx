"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { pinStatus, unlockWithPin } from "@/lib/change-pin-actions";
import type { PinEntity } from "@/lib/change-pin";
import { useT } from "@/i18n/client";

export type PinTarget = { entity: PinEntity; id: string };

/** A pass is good for 10 minutes on the server; ask again a little before that. */
const PASS_MS = 9 * 60_000;

/**
 * Before a form changes or deletes a record that someone else entered, asks
 * for the change PIN. The person who entered the record is not asked.
 *
 *   const pin = usePinGate({ entity: "crop", id: crop.id });
 *   <form onSubmit={(e) => { if (pin.onSubmit(e)) guard.onSubmit(e); }}>{pin.dialog}...</form>
 */
export function usePinGate(target?: PinTarget) {
  const t = useT().pin;
  const pass = useRef<{ value: string; at: number } | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const submitter = useRef<HTMLElement | null>(null);
  const busy = useRef(false);
  const [ask, setAsk] = useState<{ ownerName: string | null; isSet: boolean } | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const ready = () => !target || (pass.current !== null && Date.now() - pass.current.at < PASS_MS);

  function release() {
    const f = form.current;
    if (!f || !pass.current) return;
    let input = f.querySelector<HTMLInputElement>('input[name="pinPass"]');
    if (!input) {
      input = document.createElement("input");
      input.type = "hidden";
      input.name = "pinPass";
      f.appendChild(input);
    }
    input.value = pass.current.value;
    const s = submitter.current;
    f.requestSubmit(s && f.contains(s) ? s : undefined);
  }

  /** Call first in the form's onSubmit. Returns false when the submit was stopped to ask for the PIN. */
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (ready()) return true;
    e.preventDefault();
    if (busy.current || !target) return false;
    busy.current = true;
    form.current = e.currentTarget;
    submitter.current = (e.nativeEvent as SubmitEvent).submitter ?? null;
    pinStatus(target.entity, target.id)
      .then((status) => {
        if (!status.needed) {
          pass.current = { value: "", at: Date.now() };
          release();
        } else {
          setValue("");
          setError(status.isSet ? null : t.notSet);
          setAsk(status);
        }
      })
      .finally(() => (busy.current = false));
    return false;
  }

  async function unlock() {
    if (!target || checking) return;
    setChecking(true);
    try {
      const result = await unlockWithPin(target.entity, target.id, value);
      if ("pass" in result) {
        pass.current = { value: result.pass, at: Date.now() };
        setAsk(null);
        release();
      } else {
        setError(result.error);
        setValue("");
      }
    } finally {
      setChecking(false);
    }
  }

  const close = () => setAsk(null);

  // No <form> here: React passes submit events up to the form this sits in.
  const dialog =
    ask &&
    createPortal(
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center bg-green-950/50 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pin-gate-title"
        onMouseDown={(ev) => ev.target === ev.currentTarget && close()}
        onKeyDown={(ev) => ev.key === "Escape" && close()}
      >
        <div className="grid w-full max-w-sm gap-3 rounded-3xl bg-white p-6 shadow-lift">
          <div className="mb-1 flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-gold-200 to-gold-400 text-green-950">
              <KeyRound className="h-5 w-5" />
            </span>
            <h2 id="pin-gate-title" className="text-lg font-bold text-gray-900">
              {t.title}
            </h2>
          </div>
          <p className="text-sm text-gray-700">{ask.ownerName ? t.enteredBy(ask.ownerName) : t.enteredByUnknown}</p>
          <p className="text-sm text-gray-600">{t.ask}</p>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 ring-1 ring-inset ring-red-200">
              {error}
            </p>
          )}
          {ask.isSet && (
            <Input
              id="pin-gate-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              autoFocus
              aria-label={t.label}
              placeholder="••••"
              value={value}
              onChange={(ev) => setValue(ev.target.value.replace(/\D/g, "").slice(0, 4))}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") {
                  ev.preventDefault();
                  if (value.length === 4) void unlock();
                }
              }}
              className="text-center text-2xl tracking-[0.5em]"
            />
          )}
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>
              {t.cancel}
            </Button>
            {ask.isSet && (
              <Button type="button" variant="gold" disabled={value.length !== 4 || checking} onClick={() => void unlock()}>
                {checking ? t.checking : t.unlock}
              </Button>
            )}
          </div>
        </div>
      </div>,
      document.body,
    );

  return { onSubmit, ready, dialog };
}
