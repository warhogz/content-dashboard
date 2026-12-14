"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, Check, Clapperboard, GalleryHorizontalEnd, LoaderCircle, Megaphone, Newspaper, PenLine, Users } from "lucide-react";
import { AccountSwitch } from "@/components/account-context";
import { usePageLoading } from "@/lib/page-loading";
import { publicPath, reelSectionOf } from "@/lib/sections";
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

/** The menu item an address belongs to: /trial is a part of «Рилс», /plan/2026-12-14 of «План». */
function menuSection(address: string) {
  const path = publicPath(address.split("?")[0]);
  if (path.startsWith("/plan/")) return "/plan";
  return reelSectionOf(path) ? "/" : path;
}

function adminPath(section: string) {
  return section === "/" ? "/admin" : `/admin${section}`;
}

/**
 * The address of a page that was tapped and is not here yet. The menu moves to it at once,
 * and tapping the same thing again while it loads does nothing.
 */
function usePendingPath(address: string) {
  const [pending, setPending] = useState<string | null>(null);
  const live = useRef({ address, pending });
  live.current = { address, pending };
  const clear = useCallback(() => setPending(null), []);

  useEffect(clear, [address, clear]);
  useEffect(() => {
    if (!pending) return;
    // No answer for a long time (no connection): let the person tap again.
    const timer = window.setTimeout(clear, 15_000);
    return () => window.clearTimeout(timer);
  }, [pending, clear]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") || link.origin !== window.location.origin) return;
      const path = link.pathname + link.search;
      if (path === live.current.address || path.startsWith("/api/")) return;
      if (path === live.current.pending) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      live.current.pending = path;
      // After the click is over: a menu redrawn in the middle of it loses the tapped icon, and the browser then reloads the whole site.
      window.setTimeout(() => setPending(live.current.address === path ? null : path), 0);
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", clear);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", clear);
    };
  }, [clear]);

  return pending;
}

export function Topbar() {
  const pathname = usePathname() || "/";
  const params = useSearchParams().toString();
  const search = params ? `?${params}` : "";
  const pending = usePendingPath(pathname + search);
  const skeleton = usePageLoading();
  const busy = Boolean(pending) || skeleton;
  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const section = menuSection(pending ?? pathname);
  const here = publicPath(pathname);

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

  if (pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/print")) return <NavLine on={busy} />;

  const isContent = CONTENT.some((item) => item.href === section);
  const isAds = ADS.some((item) => item.href === section);
  const canEdit = EDITABLE.includes(section);
  const href = (path: string) => (isAdmin && EDITABLE.includes(path) ? adminPath(path) : path);

  const editLink = canEdit ? (
    <Link
      // The same view in the other mode: the open tile, its filter, the week of the plan.
      href={(isAdmin ? here : adminPath(here)) + search}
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
      <NavLine on={busy} />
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
                <NavPill key={item.href} item={item} active={item.href === section} busy={busy && item.href === section} href={href(item.href)} />
              ))}
              <span className="mx-1.5 h-5 w-px bg-[var(--hair-strong)]" />
              {ADS.map((item) => (
                <NavPill key={item.href} item={item} active={item.href === section} busy={busy && item.href === section} href={href(item.href)} />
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
            const Icon = active && busy ? LoaderCircle : tab.icon;
            return (
              <Link
                key={tab.href}
                href={href(tab.href)}
                className={cn(
                  "flex h-full items-center justify-center gap-2 rounded-full text-[13px] font-medium transition-all duration-500 [transition-timing-function:var(--spring)]",
                  "active:scale-95",
                  active ? "flex-[1.7] bg-[var(--ink)] text-white shadow-[0_6px_16px_-6px_rgba(18,17,19,.6)]" : "flex-1 text-[var(--ink-soft)]"
                )}
              >
                <Icon className={cn("h-[21px] w-[21px] shrink-0", active && busy && "animate-spin")} strokeWidth={active && busy ? 2 : 1.6} />
                {active ? <span className="truncate">{tab.label}</span> : <span className="sr-only">{tab.label}</span>}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

/** A thin burgundy line at the very top while a page is on its way. */
function NavLine({ on }: { on: boolean }) {
  return <div className="nav-line no-print" data-on={on} aria-hidden />;
}

function NavPill({ item, active, busy, href }: { item: NavItem; active: boolean; busy: boolean; href: string }) {
  const Icon = busy ? LoaderCircle : item.icon;
  return (
    <Link
      href={href}
      data-active={active}
      title={item.label}
      className={cn(
        "relative z-[1] inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-[450] transition-colors duration-300",
        active ? "text-white" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
      )}
    >
      <Icon className={cn("h-[17px] w-[17px]", busy && "animate-spin")} strokeWidth={busy ? 2 : 1.6} />
      {/* Tablet: words only for the open section, otherwise the bar is wider than the screen. */}
      <span className={active ? undefined : "sr-only lg:not-sr-only"}>{item.label}</span>
    </Link>
  );
}
