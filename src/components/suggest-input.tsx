"use client";

import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/form-controls";
import { hasSinhala, soundKey, toSinglish } from "@/lib/singlish";
import { cn } from "@/lib/utils";
import { useLocale } from "@/i18n/client";

/** One suggestion. `value` is what goes into the field; `keys` are extra words it can be found by. */
export type Suggestion = {
  value: string;
  /** Shown name in each language (defaults to the value). */
  en?: string;
  si?: string;
  keys?: string[];
};

type Indexed = Suggestion & { index: string[] };

/** Search words for a suggestion: its names, extra keys and their "sound keys" (so Singlish finds Sinhala). */
function indexOf(s: Suggestion): string[] {
  const words = [s.value, s.en, s.si, ...(s.keys ?? [])].filter(Boolean) as string[];
  const all = new Set<string>();
  for (const w of words) {
    all.add(w.toLowerCase());
    all.add(soundKey(w));
    if (hasSinhala(w)) all.add(toSinglish(w).toLowerCase());
  }
  return [...all].filter(Boolean);
}

/** Best matches for typed text in English, Sinhala or Singlish (prefix matches first). */
export function findSuggestions(options: Indexed[], query: string, limit = 8): Indexed[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2 && !hasSinhala(q)) return [];
  const qKey = soundKey(q);
  const scored: { s: Indexed; score: number }[] = [];
  for (const s of options) {
    let score = Infinity;
    for (const key of s.index) {
      const words = key.split(" ");
      if (key.startsWith(q) || (qKey && key.startsWith(qKey))) score = Math.min(score, 0);
      else if (words.some((w) => w.startsWith(q) || (qKey && w.startsWith(qKey)))) score = Math.min(score, 1);
      else if (q.length >= 3 && (key.includes(q) || (qKey.length >= 3 && key.includes(qKey)))) score = Math.min(score, 2);
    }
    if (score < Infinity) scored.push({ s, score });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.s);
}

// Lets the Singlish check find the suggestions of a field (see useSinglishGuard).
const registry = new WeakMap<HTMLInputElement, Indexed[]>();
export function suggestionsFor(el: Element): Indexed[] | undefined {
  return registry.get(el as HTMLInputElement);
}

/**
 * Text field with type-ahead suggestions. Typing 2-3 letters in English,
 * Sinhala or Singlish (e.g. "tom", "තක", "thak") lists matching values.
 */
export const SuggestInput = forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
    options: Suggestion[];
    onChange?: (value: string) => void;
    /** Called when a suggestion is picked (e.g. to fill other fields). */
    onPick?: (s: Suggestion) => void;
    /**
     * What a picked suggestion puts in the field: the name shown in the current
     * language ("shown", default) or its fixed value (e.g. catalogue vegetables).
     */
    pickValue?: "shown" | "value";
  }
>(function SuggestInput({ options, onChange, onPick, pickValue = "shown", className, defaultValue, ...props }, ref) {
  const locale = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inputRef.current!);
  const listId = useId();
  const indexed = useMemo<Indexed[]>(() => options.map((o) => ({ ...o, index: indexOf(o) })), [options]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => (open ? findSuggestions(indexed, query) : []), [open, indexed, query]);

  useEffect(() => {
    if (inputRef.current) registry.set(inputRef.current, indexed);
  }, [indexed]);

  const label = (s: Suggestion) => (locale === "si" ? s.si ?? s.value : s.en ?? s.value);
  const other = (s: Suggestion) => {
    const shown = label(s);
    const alt = locale === "si" ? s.en ?? s.value : s.si;
    return alt && alt !== shown ? alt : undefined;
  };

  function pick(s: Suggestion) {
    const el = inputRef.current;
    const value = pickValue === "value" ? s.value : label(s);
    if (el) {
      el.value = value;
      el.dataset.known = "1";
    }
    setQuery(value);
    setOpen(false);
    onChange?.(value);
    onPick?.(s);
  }

  return (
    <div className="relative">
      <Input
        {...props}
        ref={inputRef}
        defaultValue={defaultValue}
        autoComplete="off"
        role="combobox"
        aria-expanded={matches.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        className={className}
        onChange={(e) => {
          const v = e.target.value;
          // A value picked from (or exactly equal to) a suggestion needs no Singlish check.
          const typed = v.trim().toLowerCase();
          e.target.dataset.known = indexed.some((s) => [s.value, s.en, s.si].some((n) => n?.toLowerCase() === typed))
            ? "1"
            : "";
          setQuery(v);
          setOpen(true);
          setActive(0);
          onChange?.(v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!matches.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % matches.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a - 1 + matches.length) % matches.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(matches[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {matches.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1 max-h-64 overflow-auto rounded-xl border border-gray-200 bg-white p-1 shadow-lift"
        >
          {matches.map((s, i) => (
            <li
              key={s.value}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(s);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-sm",
                i === active ? "bg-green-50 text-green-900" : "text-gray-800",
              )}
            >
              <span className="font-medium">{label(s)}</span>
              {other(s) && <span className="text-xs text-gray-500">{other(s)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});
