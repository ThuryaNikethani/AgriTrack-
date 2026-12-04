import Link from "next/link";
import { X } from "lucide-react";
import { getT } from "@/i18n/server";

/** "Showing: Low stock · Show all" bar shown above a list that a stat card has filtered. */
export async function ActiveFilter({ label, clearHref }: { label: string; clearHref: string }) {
  const f = (await getT()).filter;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-green-200 bg-green-50/70 px-4 py-2.5 text-sm text-green-900 print:hidden">
      <span>
        {f.showing}: <strong>{label}</strong>
      </span>
      <Link href={clearHref} className="ml-auto inline-flex items-center gap-1 font-semibold text-green-700 hover:underline">
        <X className="h-3.5 w-3.5" /> {f.showAll}
      </Link>
    </div>
  );
}
