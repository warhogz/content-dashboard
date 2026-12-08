"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Check, Clapperboard, GalleryHorizontalEnd, Megaphone, PenLine } from "lucide-react";
import { AccountSwitch } from "@/components/account-context";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string };

const CONTENT: NavItem[] = [
  { href: "/", label: "Рилс" },
  { href: "/carousels", label: "Карусели" },
  { href: "/plan", label: "План" }
];

const ADS: NavItem[] = [
  { href: "/bloggers", label: "Блогеры" },
  { href: "/press", label: "Пресса" }
];

const TABS = [
  { href: "/", label: "Рилс", icon: Clapperboard, match: ["/"] },
  { href: "/carousels", label: "Карусели", icon: GalleryHorizontalEnd, match: ["/carousels"] },
  { href: "/plan", label: "План", icon: CalendarDays, match: ["/plan"] },
  { href: "/bloggers", label: "Реклама", icon: Megaphone, match: ["/bloggers", "/press"] }
];

// Pages that have both a view mode and an edit mode (/admin/...).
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
  if (pathname.startsWith("/login") || pathname.startsWith("/auth")) return null;

  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const section = publicPath(pathname);
  const isContent = CONTENT.some((item) => item.href === section);
  const isAds = ADS.some((item) => item.href === section);
  const canEdit = EDITABLE.includes(section);
  const href = (item: NavItem) => (isAdmin ? adminPath(item.href) : item.href);

  const editLink = canEdit ? (
    <Link
      href={isAdmin ? section : adminPath(section)}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition",
        isAdmin ? "bg-[var(--burgundy)] text-white" : "border border-[var(--hair)] bg-white text-[var(--ink-soft)] hover:text-[var(--ink)]"
      )}
      title={isAdmin ? "Выйти из режима правки" : "Режим правки (нужен вход)"}
    >
      {isAdmin ? <Check className="h-4 w-4" /> : <PenLine className="h-4 w-4" />}
      <span className={isAdmin ? "" : "hidden sm:inline"}>{isAdmin ? "Готово" : "Править"}</span>
    </Link>
  ) : null;

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-[var(--hair)] bg-[rgba(244,240,234,.88)] backdrop-blur-xl">
        <div className="page-shell flex h-14 items-center gap-4 md:h-16">
          <Link href={isAdmin ? "/admin" : "/"} className="flex items-baseline gap-2">
            <span className="text-[17px] font-extrabold tracking-[0.28em] text-[var(--ink)]">NOBÉL</span>
            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-faint)] lg:inline">контент</span>
          </Link>

          <nav className="ml-4 hidden items-center gap-6 md:flex" aria-label="Разделы">
            <NavGroup label="Контент" items={CONTENT} section={section} href={href} />
            <span className="h-5 w-px bg-[var(--hair-strong)]" />
            <NavGroup label="Реклама" items={ADS} section={section} href={href} />
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {isContent ? <AccountSwitch /> : null}
            {editLink}
          </div>
        </div>

        {isAds ? (
          <div className="page-shell flex gap-2 pb-3 md:hidden">
            {ADS.map((item) => (
              <Link key={item.href} href={href(item)} className="chip" data-active={item.href === section}>
                {item.label}
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      <nav
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-[var(--hair)] bg-[rgba(251,249,246,.94)] backdrop-blur-xl md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Разделы"
      >
        <div className="grid h-[var(--tabbar-h)] grid-cols-4">
          {TABS.map((tab) => {
            const active = tab.match.includes(section);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={isAdmin && canEdit ? adminPath(tab.href) : tab.href}
                className="flex flex-col items-center justify-center gap-1 text-[11px] font-bold"
                style={{ color: active ? "var(--ink)" : "var(--ink-faint)" }}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.7} />
                {tab.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function NavGroup({ label, items, section, href }: { label: string; items: NavItem[]; section: string; href: (item: NavItem) => string }) {
  return (
    <div className="flex items-center gap-1">
      <span className="eyebrow mr-2 hidden xl:inline">{label}</span>
      {items.map((item) => {
        const active = item.href === section;
        return (
          <Link
            key={item.href}
            href={href(item)}
            className="relative rounded-full px-3 py-1.5 text-[14px] font-bold transition"
            style={{ color: active ? "var(--ink)" : "var(--ink-faint)", background: active ? "rgba(29,30,32,.06)" : "transparent" }}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
