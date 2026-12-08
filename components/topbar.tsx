"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Check, Clapperboard, GalleryHorizontalEnd, Megaphone, Newspaper, PenLine, Users } from "lucide-react";
import { AccountSwitch } from "@/components/account-context";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: typeof Clapperboard };

const CONTENT: NavItem[] = [
  { href: "/", label: "Рилс", icon: Clapperboard },
  { href: "/carousels", label: "Карусели", icon: GalleryHorizontalEnd },
  { href: "/plan", label: "План", icon: CalendarDays }
];

const ADS: NavItem[] = [
  { href: "/bloggers", label: "Блогеры", icon: Users },
  { href: "/press", label: "Пресса", icon: Newspaper }
];

const TABS = [
  { href: "/", label: "Рилс", icon: Clapperboard, match: ["/"] },
  { href: "/carousels", label: "Карусели", icon: GalleryHorizontalEnd, match: ["/carousels"] },
  { href: "/plan", label: "План", icon: CalendarDays, match: ["/plan"] },
  { href: "/bloggers", label: "Реклама", icon: Megaphone, match: ["/bloggers", "/press"] }
];

// Sections that have both a view mode and an edit mode (/admin/...).
const EDITABLE = ["/", "/carousels", "/plan", "/bloggers", "/press"];

function publicPath(pathname: string) {
  if (pathname === "/admin") return "/";
  if (pathname.startsWith("/admin/")) return pathname.slice("/admin".length);
  return pathname;
}

function adminPath(section: string) {
  return section === "/" ? "/admin" : `/admin${section}`;
}

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--ink)] text-[13px] font-bold text-[var(--lime)]">N</span>
      <span className="text-[16px] font-semibold tracking-[-0.02em]">Nobél</span>
    </span>
  );
}

export function Topbar() {
  const pathname = usePathname() || "/";
  if (pathname.startsWith("/login") || pathname.startsWith("/auth")) return null;

  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const section = publicPath(pathname);
  const isContent = CONTENT.some((item) => item.href === section);
  const isAds = ADS.some((item) => item.href === section);
  const canEdit = EDITABLE.includes(section);
  const href = (path: string) => (isAdmin && EDITABLE.includes(path) ? adminPath(path) : path);

  const editLink = canEdit ? (
    <Link
      href={isAdmin ? section : adminPath(section)}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition",
        isAdmin ? "bg-[var(--lime)] text-[var(--ink)]" : "bg-white/80 text-[var(--ink)] hover:bg-white"
      )}
      title={isAdmin ? "Выйти из режима правки" : "Режим правки (нужен вход)"}
    >
      {isAdmin ? <Check className="h-4 w-4" strokeWidth={2.4} /> : <PenLine className="h-4 w-4" />}
      <span className={isAdmin ? "" : "hidden sm:inline"}>{isAdmin ? "Готово" : "Править"}</span>
    </Link>
  ) : null;

  return (
    <>
      <header className="no-print relative z-40 pt-3 md:sticky md:top-0 md:pt-4">
        <div className="page-shell">
          <div className="flex h-14 items-center gap-3 md:glass md:h-[60px] md:rounded-full md:pl-3 md:pr-2">
            <Link href={isAdmin ? "/admin" : "/"} className="shrink-0">
              <Logo />
            </Link>

            <nav className="mx-auto hidden items-center gap-1 md:flex" aria-label="Разделы">
              {CONTENT.map((item) => (
                <NavPill key={item.href} item={item} active={item.href === section} href={href(item.href)} />
              ))}
              <span className="mx-2 h-6 w-px bg-[var(--hair-strong)]" />
              {ADS.map((item) => (
                <NavPill key={item.href} item={item} active={item.href === section} href={href(item.href)} />
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-2 md:ml-0">
              {isContent ? <AccountSwitch /> : null}
              {editLink}
            </div>
          </div>

          {isAds ? (
            <div className="mt-2 flex gap-2 md:hidden">
              {ADS.map((item) => (
                <Link key={item.href} href={href(item.href)} className="chip" data-active={item.href === section}>
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      <nav className="no-print fixed inset-x-3 z-40 md:hidden" style={{ bottom: "max(12px, env(safe-area-inset-bottom))" }} aria-label="Разделы">
        <div className="glass mx-auto flex h-[64px] max-w-md items-center justify-between rounded-full p-1.5">
          {TABS.map((tab) => {
            const active = tab.match.includes(section);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={href(tab.href)}
                className={cn(
                  "flex h-full items-center justify-center gap-1.5 rounded-full text-[13px] font-medium transition-all",
                  active ? "flex-[1.6] bg-[var(--ink)] text-white" : "flex-1 text-[var(--ink-soft)]"
                )}
              >
                <Icon className="h-[20px] w-[20px] shrink-0" strokeWidth={1.8} />
                {active ? <span className="truncate">{tab.label}</span> : <span className="sr-only">{tab.label}</span>}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function NavPill({ item, active, href }: { item: NavItem; active: boolean; href: string }) {
  const Icon = item.icon;
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition",
        active ? "bg-[var(--ink)] text-white" : "text-[var(--ink-soft)] hover:bg-white/70 hover:text-[var(--ink)]"
      )}
    >
      <Icon className="h-4 w-4" strokeWidth={1.8} />
      {item.label}
    </Link>
  );
}
