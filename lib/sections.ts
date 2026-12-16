import type { ProjectKey } from "@/lib/types";

/*
  Addresses that can be sent to someone.
  The Reels page has a section per tile: /new, /ready, /trial, and the tile «Другое» holds three:
  /creative, /postponed, /trash (and the same under /admin).
  The account (LA / Mena) lives in a cookie of each phone, so a link that must open the same thing
  for everyone carries it: ?account=la | mena.
*/

export type ReelSection = "new" | "ready" | "trial" | "creative" | "postponed" | "trash";

export const REEL_SECTION_TITLE: Record<ReelSection, string> = {
  new: "Новые",
  ready: "Готовы к публикации",
  trial: "Пробный режим",
  creative: "Креативы",
  postponed: "Отложенные",
  trash: "Корзина"
};

/** The sections behind the tile «Другое», in the order they are shown. */
export const OTHER_SECTIONS = ["creative", "postponed", "trash"] as const satisfies readonly ReelSection[];
export const isOtherSection = (section: ReelSection | null): section is (typeof OTHER_SECTIONS)[number] => (OTHER_SECTIONS as readonly string[]).includes(section ?? "");

const isReelSection = (value: string): value is ReelSection => Object.hasOwn(REEL_SECTION_TITLE, value);

/** "/admin/trial" → "/trial", "/admin" → "/" */
export function publicPath(pathname: string) {
  if (pathname === "/admin") return "/";
  return pathname.startsWith("/admin/") ? pathname.slice("/admin".length) : pathname;
}

/** Which tile of the Reels page an address opens; null = all reels (or another page). */
export function reelSectionOf(pathname: string): ReelSection | null {
  const name = publicPath(pathname).slice(1);
  return isReelSection(name) ? name : null;
}

export function reelSectionPath(section: ReelSection | null, admin: boolean) {
  if (!section) return admin ? "/admin" : "/";
  return `${admin ? "/admin" : ""}/${section}`;
}

export const ACCOUNT_PARAM = "account";

export function accountFromParam(value: string | null | undefined): ProjectKey | null {
  const key = value?.toLowerCase();
  if (key === "la" || key === "main") return "main";
  return key === "mena" ? "mena" : null;
}

export const accountToParam = (account: ProjectKey) => (account === "mena" ? "mena" : "la");

/** /plan/2026-12-14?account=la — the plan opened on that week. */
export const planWeekPath = (mondayIso: string, account: ProjectKey) => `/plan/${mondayIso}?${ACCOUNT_PARAM}=${accountToParam(account)}`;
