"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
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

export function Topbar() {
  const pathname = usePathname() || "/";
  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const section = publicPath(pathname);

  // Black pill that slides to the active section.
  useLayoutEffect(() => {
    const measure = () => {
      const active = navRef.current?.querySelector<HTMLElement>("[data-active='true']");
      setIndicator(active ? { left: active.offsetLeft, width: active.offsetWidth } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => window.removeEventListener("resize", measure);
  }, [section]);

  if (pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/print")) return null;

  const isContent = CONTENT.some((item) => item.href === section);
  const isAds = ADS.some((item) => item.href === section);
  const canEdit = EDITABLE.includes(section);
  const href = (path: string) => (isAdmin && EDITABLE.includes(path) ? adminPath(path) : path);

  const editLink = canEdit ? (
    <Link
      href={isAdmin ? section : adminPath(section)}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-full text-[14px] font-medium transition-all duration-300",
        isAdmin ? "wine px-4" : "w-11 justify-center bg-white shadow-[0_1px_2px_rgba(18,17,19,.06)] hover:scale-105"
      )}
      title={isAdmin ? "Выйти из режима правки" : "Режим правки (нужен вход)"}
      aria-label={isAdmin ? "Готово" : "Править"}
    >
      {isAdmin ? <Check className="h-4 w-4" strokeWidth={2.4} /> : <PenLine className="h-[18px] w-[18px]" strokeWidth={1.7} />}
      {isAdmin ? <span>Готово</span> : null}
    </Link>
  ) : null;

  return (
    <>
      <header className="no-print relative z-40 pt-[max(12px,env(safe-area-inset-top))] md:sticky md:top-0 md:pt-4">
        <div className="page-shell">
          <div className="rv flex h-14 items-center gap-3 rounded-full pl-4 pr-1.5 glass glass-clear noise md:h-16 md:pl-5 md:pr-2">
            <Link href={isAdmin ? "/admin" : "/"} className="flex shrink-0 items-baseline gap-2.5">
              <span className="text-[15px] font-semibold tracking-[.22em]">NOBÉL</span>
              <span className="hidden text-[12px] font-[450] text-[var(--ink-soft)] sm:inline">{isAdmin ? "Правка" : "Content"}</span>
            </Link>

            <nav ref={navRef} className="relative mx-auto hidden items-center gap-0.5 rounded-full bg-[rgba(18,17,19,.04)] p-1 md:flex" aria-label="Разделы">
              {indicator ? (
                <span
                  className="absolute bottom-1 top-1 rounded-full bg-[var(--ink)] shadow-[0_6px_16px_-6px_rgba(18,17,19,.6)] transition-[left,width] duration-500 [transition-timing-function:var(--spring)]"
                  style={{ left: indicator.left, width: indicator.width }}
                />
              ) : null}
              {CONTENT.map((item) => (
                <NavPill key={item.href} item={item} active={item.href === section} href={href(item.href)} />
              ))}
              <span className="mx-1.5 h-5 w-px bg-[var(--hair-strong)]" />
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
            <div className="mt-3 flex gap-2 md:hidden">
              {ADS.map((item) => (
                <Link key={item.href} href={href(item.href)} className="chip" data-active={item.href === section}>
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      <nav
        className="tabbar no-print fixed inset-x-3 z-40 transition-transform duration-500 [transition-timing-function:var(--spring)] md:hidden"
        style={{ bottom: "max(12px, env(safe-area-inset-bottom))" }}
        aria-label="Разделы"
      >
        <div className="glass noise mx-auto flex h-16 max-w-md items-center justify-between gap-1 rounded-full p-1.5">
          {TABS.map((tab) => {
            const active = tab.match.includes(section);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={href(tab.href)}
                className={cn(
                  "flex h-full items-center justify-center gap-2 rounded-full text-[13px] font-medium transition-all duration-500 [transition-timing-function:var(--spring)]",
                  active ? "flex-[1.7] bg-[var(--ink)] text-white shadow-[0_6px_16px_-6px_rgba(18,17,19,.6)]" : "flex-1 text-[var(--ink-soft)]"
                )}
              >
                <Icon className="h-[21px] w-[21px] shrink-0" strokeWidth={1.6} />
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
      data-active={active}
      className={cn(
        "relative z-[1] inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-[450] transition-colors duration-300",
        active ? "text-white" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
      )}
    >
      <Icon className="h-[17px] w-[17px]" strokeWidth={1.6} />
      {item.label}
    </Link>
  );
}
