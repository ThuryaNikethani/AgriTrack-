"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Sidebar } from "./sidebar";
import { findNavItem } from "./nav-items";
import { useT } from "@/i18n/client";

export function AppShell({
  isAdmin,
  unread = 0,
  pendingRequests = 0,
  topbar,
  children,
}: {
  isAdmin: boolean;
  unread?: number;
  pendingRequests?: number;
  topbar?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const current = findNavItem(pathname);
  const t = useT();

  return (
    <div className="flex min-h-screen">
      <Sidebar isAdmin={isAdmin} open={open} onClose={() => setOpen(false)} unread={unread} pendingRequests={pendingRequests} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-gray-200/60 bg-white/70 px-4 backdrop-blur-xl sm:px-8 print:hidden">
          <button
            className="rounded-xl p-2 text-gray-700 hover:bg-gray-100 lg:hidden"
            onClick={() => setOpen(true)}
            aria-label={t.nav.openMenu}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
            <span className="font-semibold text-gold-600">{current ? t.nav.groups[current.group] : "AgriTrack"}</span>
            {current && (
              <>
                <span className="text-gray-300">/</span>
                <span className="truncate font-semibold text-gray-800">{t.nav.items[current.href]}</span>
              </>
            )}
          </div>
          <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">{topbar}</div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] flex-1 p-4 sm:p-8 print:max-w-none print:p-0">{children}</main>
        <footer className="px-8 pb-6 text-center text-xs text-gray-400 print:hidden">
          {t.nav.footer(new Date().getFullYear())}
        </footer>
      </div>
    </div>
  );
}
