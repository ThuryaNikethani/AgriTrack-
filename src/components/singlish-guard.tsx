"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { findSuggestions, suggestionsFor } from "@/components/suggest-input";
import { hasLatin, hasSinhala, looksLikeSinglish, toSinhala } from "@/lib/singlish";
import { useLocale, useT } from "@/i18n/client";

type TextField = HTMLInputElement | HTMLTextAreaElement;
type Choice = "si" | "en" | "suggestion";
type Ask = {
  el: TextField;
  label: string;
  typed: string;
  sinhala: string;
  suggestion?: { value: string; shown: string };
  choice: Choice;
};

// The English word list (~160 KB) is loaded once, in the background.
let english: Set<string> | null = null;
let loading: Promise<Set<string>> | null = null;
function loadEnglish() {
  loading ??= import("@/lib/english-words").then(({ ENGLISH_WORDS }) => (english = new Set(ENGLISH_WORDS.split(" "))));
  return loading;
}

// Text kept in English letters is remembered on this device and not asked again.
const KEEP_KEY = "agritrack:keep-as-typed";
function keptTexts(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEEP_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function rememberKept(texts: string[]) {
  try {
    const all = keptTexts();
    texts.forEach((t) => all.add(t.trim().toLowerCase()));
    localStorage.setItem(KEEP_KEY, JSON.stringify([...all].slice(-500)));
  } catch {
    /* storage unavailable - just ask again next time */
  }
}

/** Sets a field's value so React and the form both see it. */
function setFieldValue(el: TextField, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function labelOf(el: TextField): string {
  const byFor = el.id ? el.form?.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
  return (byFor?.textContent ?? el.getAttribute("aria-label") ?? el.name).trim();
}

/** Text fields worth checking: free text in English letters (not e-mails, passwords, numbers or codes). */
function candidateFields(form: HTMLFormElement): TextField[] {
  const kept = keptTexts();
  return [...form.querySelectorAll<TextField>("input, textarea")].filter((el) => {
    if (el instanceof HTMLInputElement && !["text", "search", ""].includes(el.type)) return false;
    if (el.disabled || el.readOnly || !el.name || el.dataset.noTranslit !== undefined) return false;
    if (el.dataset.known === "1") return false;
    // Values that were already saved and not changed are not asked about again.
    if (el.defaultValue && el.value === el.defaultValue) return false;
    const v = el.value.trim();
    return v.length > 1 && hasLatin(v) && !hasSinhala(v) && !kept.has(v.toLowerCase());
  });
}

/**
 * Before a form is saved, finds fields typed in Singlish and asks whether to
 * save them in Sinhala letters or keep them as typed.
 *
 *   const guard = useSinglishGuard();
 *   <form action={formAction} onSubmit={guard.onSubmit}>...</form>
 *   {guard.dialog}
 */
export function useSinglishGuard() {
  const t = useT();
  const s = t.singlish;
  const locale = useLocale();
  const bypass = useRef(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [asks, setAsks] = useState<Ask[] | null>(null);

  useEffect(() => {
    loadEnglish().catch(() => {});
  }, []);

  function buildAsks(fields: TextField[], words: Set<string>): Ask[] {
    return fields
      .filter((el) => looksLikeSinglish(el.value, words))
      .map((el) => {
        const typed = el.value.trim();
        const options = el instanceof HTMLInputElement ? suggestionsFor(el) : undefined;
        const best = options ? findSuggestions(options, typed, 1)[0] : undefined;
        const shown = best ? (locale === "si" ? best.si ?? best.value : best.en ?? best.value) : "";
        return {
          el,
          label: labelOf(el),
          typed,
          sinhala: toSinhala(typed),
          suggestion: best ? { value: best.value, shown } : undefined,
          choice: best ? "suggestion" : "si",
        } satisfies Ask;
      });
  }

  function resubmit(form: HTMLFormElement) {
    bypass.current = true;
    form.requestSubmit();
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (bypass.current) {
      bypass.current = false;
      return;
    }
    const form = e.currentTarget;
    const fields = candidateFields(form);
    if (fields.length === 0) return;

    if (english) {
      const found = buildAsks(fields, english);
      if (found.length === 0) return;
      e.preventDefault();
      formRef.current = form;
      setAsks(found);
      return;
    }
    // Word list not loaded yet: wait for it, then continue.
    e.preventDefault();
    loadEnglish()
      .then((words) => {
        const found = buildAsks(fields, words);
        if (found.length === 0) return resubmit(form);
        formRef.current = form;
        setAsks(found);
      })
      .catch(() => resubmit(form));
  }

  function confirm() {
    if (!asks || !formRef.current) return;
    for (const a of asks) {
      const value = a.choice === "si" ? a.sinhala : a.choice === "suggestion" ? a.suggestion!.value : a.typed;
      setFieldValue(a.el, value);
    }
    rememberKept(asks.filter((a) => a.choice === "en").map((a) => a.typed));
    const form = formRef.current;
    setAsks(null);
    // Let React apply the new values first.
    setTimeout(() => resubmit(form), 0);
  }

  const update = (i: number, patch: Partial<Ask>) =>
    setAsks((list) => list && list.map((a, j) => (j === i ? { ...a, ...patch } : a)));

  // Rendered into <body>: cards use transforms, which would trap a fixed overlay inside them.
  const dialog = asks && typeof document !== "undefined" ? createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-green-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-3xl bg-white p-6 shadow-lift">
        <div className="mb-4 flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-gold-200 to-gold-400 text-green-950">
            <Languages className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-gray-900">{s.dialogTitle}</h2>
            <p className="mt-1 text-sm text-gray-600">{s.dialogText}</p>
          </div>
        </div>

        <div className="space-y-4">
          {asks.map((a, i) => (
            <fieldset key={i} className="rounded-2xl border border-gray-200 p-4">
              <legend className="px-1 text-sm font-semibold text-green-800">{a.label}</legend>
              <p className="mb-3 text-sm text-gray-500">
                {s.youTyped}: <strong className="text-gray-900">{a.typed}</strong>
              </p>
              {a.suggestion && (
                <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    className="accent-green-700"
                    checked={a.choice === "suggestion"}
                    onChange={() => update(i, { choice: "suggestion" })}
                  />
                  {s.suggestion}: <strong>{a.suggestion.shown}</strong>
                </label>
              )}
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="radio" className="accent-green-700" checked={a.choice === "si"} onChange={() => update(i, { choice: "si" })} />
                {s.asSinhala}
              </label>
              {a.choice === "si" && (
                <div className="mb-2 ml-6 mt-2">
                  <Input
                    value={a.sinhala}
                    onChange={(e) => update(i, { sinhala: e.target.value })}
                    lang="si"
                    data-no-translit
                    aria-label={s.asSinhala}
                  />
                  <p className="mt-1 text-xs text-gray-500">{s.asSinhalaHint}</p>
                </div>
              )}
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
                <input type="radio" className="accent-green-700" checked={a.choice === "en"} onChange={() => update(i, { choice: "en" })} />
                {s.asTyped}
              </label>
            </fieldset>
          ))}
        </div>

        <p className="mt-4 text-xs text-gray-500">{s.rememberNote}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setAsks(null)}>
            {s.cancel}
          </Button>
          <Button type="button" onClick={confirm}>
            {s.save}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  ) : null;

  return { onSubmit, dialog };
}
