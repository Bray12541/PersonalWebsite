"use client";

import {
  NotebookPen,
  Film,
  Images,
  LayoutDashboard,
  Link2,
  MessagesSquare,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/profile", label: "Profile", icon: UserRound },
  { href: "/admin/links", label: "Links", icon: Link2 },
  { href: "/admin/gallery", label: "Gallery", icon: Images },
  { href: "/admin/movies", label: "Movies", icon: Film },
  { href: "/admin/posts", label: "Log", icon: NotebookPen },
  { href: "/admin/guestbook", label: "Guestbook", icon: MessagesSquare },
  { href: "/admin/account", label: "Account", icon: ShieldCheck },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin sections"
      className={cn(
        compact ? "grid grid-cols-3 gap-1" : "flex flex-col gap-1",
      )}
    >
      {ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl border px-3 text-[13px] transition",
              compact
                ? "h-9 justify-center gap-1.5 border-transparent px-1 text-[11px]"
                : "h-10",
              active
                ? "border-white/10 bg-white/[0.06] text-white"
                : "border-transparent text-white/45 hover:bg-white/[0.03] hover:text-white/80",
            )}
          >
            <Icon
              className={cn(
                "admin-nav-icon h-4 w-4 shrink-0",
                active ? "text-white/80" : "text-white/35",
              )}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">{item.label}</span>
            {active && !compact ? (
              <span
                aria-hidden="true"
                className="ml-auto h-1 w-1 rounded-full bg-[var(--accent)]"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
