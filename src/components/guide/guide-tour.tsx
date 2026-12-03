"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, PlayCircle, X } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { markGuideSeen } from "@/app/(app)/guide/actions";
import { guideSteps } from "./steps";

const OPEN_EVENT = "agritrack:open-guide";

/**
 * Step-by-step welcome guide. It opens by itself the first time a new user signs
 * in (autoOpen), and again whenever a "Start the tour" button is pressed.
 */
export function GuideTour({ isAdmin, autoOpen }: { isAdmin: boolean; autoOpen: boolean }) {
  const t = useT();
  const g = t.guide;
  const steps = guideSteps(isAdmin);
  const [open, setOpen] = useState(autoOpen);
  const [index, setIndex] = useState(0);
  const saved = useRef(!autoOpen);
  const boxRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    if (!saved.current) {
      saved.current = true;
      void markGuideSeen(); // not shown again by itself
    }
  }, []);

  useEffect(() => {
    const onOpen = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const last = index === steps.length - 1;
  useEffect(() => {
    if (!open) return;
    boxRef.current?.querySelector<HTMLButtonElement>("[data-primary]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, steps.length - 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close, steps.length, index]);

  if (!open || typeof document === "undefined") return null;
  const step = steps[index];
  const text = g.steps[step.key];
  const Icon = step.icon;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-green-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
    >
      <div ref={boxRef} className="flex max-h-[92vh] w-full max-w-lg animate-fade-up flex-col overflow-hidden rounded-3xl bg-white shadow-lift">
        <div className="relative bg-gradient-to-br from-green-700 to-green-900 px-6 pb-6 pt-5 text-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gold-200">{g.stepOf(index + 1, steps.length)}</span>
            <button
              type="button"
              onClick={close}
              aria-label={g.close}
              className="rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-gold-200 to-gold-400 text-green-950 shadow-lg">
              <Icon className="h-7 w-7" />
            </span>
            <h2 id="guide-title" className="font-display text-2xl font-semibold leading-tight">
              {text.title}
            </h2>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
            <div className="h-full bg-gold-300 transition-all duration-300" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <ul className="space-y-3">
            {text.points.map((p, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-gray-700">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-green-600" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
          {step.adminOnly && (
            <p className="mt-4 inline-block rounded-full bg-gold-50 px-3 py-1 text-xs font-semibold text-gold-700 ring-1 ring-gold-200">
              {g.adminOnly}
            </p>
          )}
        </div>

        <div className="flex justify-center gap-1.5 pb-1">
          {steps.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={g.stepOf(i + 1, steps.length)}
              className={cn("h-2 rounded-full transition-all", i === index ? "w-6 bg-green-600" : "w-2 bg-gray-200 hover:bg-gray-300")}
            />
          ))}
        </div>

        <div className="flex items-center gap-2 border-t border-gray-100 px-6 py-4">
          {!last && (
            <Button type="button" variant="ghost" onClick={close}>
              {g.skip}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            {index > 0 && (
              <Button type="button" variant="outline" onClick={() => setIndex(index - 1)}>
                <ArrowLeft /> {g.back}
              </Button>
            )}
            {last ? (
              <Button data-primary type="button" variant="gold" onClick={close}>
                <Check /> {g.finish}
              </Button>
            ) : (
              <Button data-primary type="button" onClick={() => setIndex(index + 1)}>
                {g.next} <ArrowRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Opens the guide window (the GuideTour in the app layout listens for it). */
export function StartTourButton({ children, ...props }: ButtonProps) {
  const t = useT();
  return (
    <Button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} {...props}>
      <PlayCircle /> {children ?? t.guide.startTour}
    </Button>
  );
}
