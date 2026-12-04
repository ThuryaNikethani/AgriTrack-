"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Link for stat cards. When the address ends in #list, it opens the page and
 * then scrolls to that list once the new page is on screen (a plain link
 * scrolls too early, before the page has finished drawing).
 */
export function CardLink({ href, className, children, ...props }: React.ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={className}
      {...props}
      onClick={(e) => {
        const [path, id] = href.split("#");
        if (!id || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        const want = new URL(path || location.pathname, location.origin);
        router.push(href, { scroll: false });
        const started = Date.now();
        const tick = () => {
          const el = document.getElementById(id);
          const arrived = location.pathname === want.pathname && location.search === want.search;
          if (el && arrived) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            return;
          }
          if (Date.now() - started < 8000) setTimeout(tick, 80);
        };
        setTimeout(tick, 50);
      }}
    >
      {children}
    </Link>
  );
}
