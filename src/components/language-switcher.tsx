"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { LOCALES, LOCALE_LABELS } from "@/i18n/config";
import { setLocale } from "@/i18n/actions";
import { useLocale, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** සිං | EN toggle. The choice is remembered on this device. */
export function LanguageSwitcher({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={t.common.language.switchTo}
      title={t.common.language.switchTo}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl p-1 text-sm font-bold",
        tone === "light" ? "border border-gray-200/70 bg-white shadow-soft" : "bg-white/10 ring-1 ring-white/15",
        pending && "opacity-60",
        className,
      )}
    >
      <Languages className={cn("mx-1 h-4 w-4", tone === "light" ? "text-gray-400" : "text-gold-200")} />
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          disabled={pending || l === locale}
          aria-pressed={l === locale}
          lang={l}
          onClick={() =>
            startTransition(async () => {
              await setLocale(l);
              router.refresh();
            })
          }
          className={cn(
            "rounded-lg px-2.5 py-1 transition",
            l === locale
              ? "bg-gradient-to-b from-green-600 to-green-700 text-white shadow-sm"
              : tone === "light"
                ? "text-gray-600 hover:bg-green-50 hover:text-green-800"
                : "text-green-50/80 hover:bg-white/10 hover:text-white",
          )}
        >
          {LOCALE_LABELS[l].short}
        </button>
      ))}
    </div>
  );
}
