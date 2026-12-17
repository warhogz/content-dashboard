"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, CalendarDays, ChevronLeft, CircleCheck, FileDown, FlaskConical, GalleryHorizontalEnd, ImageOff, Layers, Plus, Search, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { bigNumberClass } from "@/lib/num-size";
import { useAccount, ACCOUNT_LABEL } from "@/components/account-context";
import { useToast } from "@/components/ui/toast";
import { Atmosphere } from "@/components/atmosphere";
import { CopyLinkButton } from "@/components/copy-link";
import { usePdfDownload } from "@/components/use-pdf-download";
import { calendarDay } from "@/lib/time";
import { useCountUp } from "@/components/use-count-up";
import { ReelCard, ReelCover } from "@/components/reels/reel-card";
import { ReelViewer, type ReelActions } from "@/components/reels/reel-viewer";
import { ReelEditor } from "@/components/reels/reel-editor";
import { deleteCardAction, duplicateCardAction, setReelPlaceAction, setReelPublishedAction, setReelRefAction, setReelStateAction, toggleCardHiddenAction, toggleCardPinnedAction } from "@/lib/supabase/card-actions";
import { isNewReel, isReelType, NEW_FOR_DAYS, reelState, reelStateChange, reelStateMeta, sortReels, stateMessage, type ReelState } from "@/lib/reels";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { upcomingPlanWeek } from "@/lib/plan/week";
import { planPlaces } from "@/lib/plan/placed";
import { carouselShelf, formatCarouselNumber, plural, slidesLabel } from "@/lib/carousels";
import { CarouselCover } from "@/components/carousels/carousel-parts";
import { PublishedLight } from "@/components/plan/plan-ui";
import { ACCOUNT_PARAM, accountToParam, isOtherSection, OTHER_SECTIONS, REEL_SECTION_TITLE, reelSectionOf, reelSectionPath, type ReelSection } from "@/lib/sections";
import type { PlanCard, PlanSlots } from "@/lib/plan/board";
import type { CardTypeRow, CarouselRow, ContentCard, PlanMetadataCatalogs, StatusRow } from "@/lib/types";

/** Inside a section: all of it, only new ones, only posted or not posted yet. */
type Show = "all" | "new" | "waiting" | "posted";
const SHOW_PARAM = "show";
const SHOW_LABEL: Record<Show, string> = { all: "Все", new: "Новые", waiting: "Не выложенные", posted: "Выложенные" };

const WEEKDAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const DAY = 86_400_000;

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function ts(value: string | null | undefined) {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? time : 0;
}

/* ---------- Stat tiles ---------- */

function TileHead({ icon, title, sub, dark, corner }: { icon: React.ReactNode; title: string; sub: string; dark?: boolean; corner?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 sm:items-center">
      <span className={cn("hidden h-9 w-9 shrink-0 place-items-center rounded-full backdrop-blur sm:grid", dark ? "bg-white/[.12]" : "bg-white/45")}>{icon}</span>
      <div className="min-w-0 leading-tight">
        <div className="text-[14px] font-medium leading-[1.15] sm:truncate sm:text-[15px] sm:leading-tight">{title}</div>
        <div className={cn("mt-0.5 line-clamp-2 text-[11.5px] leading-snug sm:mt-0 sm:truncate sm:text-[12px]", dark ? "text-white/65" : "text-[var(--ink-soft)]")}>{sub}</div>
      </div>
      <span className="ml-auto shrink-0">
        {corner ?? (
          <span className={cn("hidden h-9 w-9 place-items-center rounded-full sm:grid", dark ? "bg-white/[.16]" : "bg-white/60")}>
            <ArrowUpRight className="arrow-turn h-4 w-4" />
          </span>
        )}
      </span>
    </div>
  );
}

function Big({ value, unit, dark }: { value: number; unit: React.ReactNode; dark?: boolean }) {
  const shown = useCountUp(value);
  return (
    <div className="flex min-w-0 items-end gap-2.5">
      <span className={cn("num shrink-0", bigNumberClass(value))}>{shown}</span>
      <span className={cn("mb-1 min-w-0 text-[12px] leading-snug sm:text-[13px]", dark ? "text-white/65" : "text-[var(--ink-soft)]")}>{unit}</span>
    </div>
  );
}

function Tile({ className, active, onClick, index, children }: { className: string; active: boolean; onClick: () => void; index: number; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active}
      aria-pressed={active}
      className={cn("tile tile-hover rv group flex min-h-[150px] flex-col justify-between rounded-[24px] p-3.5 text-left sm:min-h-[212px] sm:rounded-[28px] sm:p-5", className)}
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className="sheen" />
      {children}
    </button>
  );
}

/* ---------- Page ---------- */

export function ReelsPage({
  cards,
  statuses,
  types,
  catalogs,
  plan,
  shelvedCarousels = [],
  editable,
  preview
}: {
  cards: ContentCard[];
  statuses: StatusRow[];
  types: CardTypeRow[];
  /** Carousels in «Креативы» / «Отложенные»: shown there as their own group under the reels. */
  shelvedCarousels?: CarouselRow[];
  catalogs?: PlanMetadataCatalogs;
  plan?: { slots: PlanSlots; cards: Record<string, PlanCard> };
  editable: boolean;
  preview: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { account } = useAccount();

  const [items, setItems] = useState(cards);
  useEffect(() => setItems(cards), [cards]);

  // The open tile and its filter live in the address (/trial?show=posted), so any view can be sent as a link.
  const section = reelSectionOf(usePathname() || "/");
  const showParam = useSearchParams().get(SHOW_PARAM) as Show | null;
  const showOptions: Show[] = isOtherSection(section) ? ["all"] : section === "ready" || section === "trial" ? ["all", "new", "waiting", "posted"] : ["all", "waiting", "posted"];
  const show: Show = showParam && showOptions.includes(showParam) ? showParam : "all";
  const [typeId, setTypeId] = useState("");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lastOpenId, setLastOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ card: ContentCard | null } | null>(null);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [now] = useState(() => Date.now());

  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses]);
  const typeById = useMemo(() => new Map(types.map((type) => [type.id, type])), [types]);
  const stateOf = useCallback((card: ContentCard) => reelState(card, statusById), [statusById]);

  // Only reels: old posts and carousels from the former feed stay in the database but are not listed.
  const scoped = useMemo(
    () => items.filter((card) => (card.project_key || "main") === account && (editable || !card.is_hidden) && isReelType(typeById.get(card.type_id) ?? card.type)),
    [items, account, editable, typeById]
  );

  const todayLabel = useMemo(() => {
    const d = calendarDay(now);
    return d ? `${WEEKDAYS[d.weekday]}, ${d.day} ${MONTHS_GEN[d.month]}` : "";
  }, [now]);

  // In work: «Готов» and «Пробный режим». Креативы, Отложенные and the trash live behind the tile «Другое».
  const inWork = useCallback((card: ContentCard) => {
    const state = stateOf(card);
    return state === "ready" || state === "trial";
  }, [stateOf]);
  const live = useMemo(() => scoped.filter(inWork), [scoped, inWork]);
  // «Выложен» = has a published mark. In «Пробный режим» that means posted as a trial reel,
  // in «Готов» it means posted for everyone («Опубликован»).
  const publishedCount = useMemo(() => live.filter((card) => card.published_at && stateOf(card) === "ready").length, [live, stateOf]);
  const trialPosted = useMemo(() => live.filter((card) => card.published_at && stateOf(card) === "trial").length, [live, stateOf]);
  const readyWaiting = useMemo(() => live.filter((card) => !card.published_at && stateOf(card) === "ready").length, [live, stateOf]);

  const counts = useMemo(() => {
    const result: Record<"all" | ReelSection, number> = { all: 0, new: 0, ready: 0, trial: 0, creative: 0, postponed: 0, trash: 0 };
    for (const card of scoped) {
      const state = stateOf(card);
      result[state] += 1;
      if (state === "ready" || state === "trial") {
        result.all += 1;
        if (isNewReel(card, now)) result.new += 1;
      }
    }
    return result;
  }, [scoped, stateOf, now]);

  /* Small charts drawn from real data */
  const addedByDay = useMemo(() => {
    const days = Array.from({ length: 14 }, () => false);
    for (const card of live) {
      const age = Math.floor((now - ts(card.created_at)) / DAY);
      if (age >= 0 && age < 14) days[13 - age] = true;
    }
    return days;
  }, [live, now]);
  const trialCovers = useMemo(() => live.filter((card) => stateOf(card) === "trial" && card.thumbnail_url).slice(0, 3), [live, stateOf]);
  const publishedShare = counts.ready ? publishedCount / counts.ready : 0;

  const newestCover = useMemo(() => {
    const newest = [...live].filter((card) => card.thumbnail_url).sort((a, b) => ts(b.created_at) - ts(a.created_at))[0];
    return newest?.thumbnail_url ? resolveCardPreviewUrl(newest.thumbnail_url, { variant: "canvas-512" }) : null;
  }, [live]);

  const week = useMemo(() => (plan ? upcomingPlanWeek(plan.slots, plan.cards, account, new Date(now)) : null), [plan, account, now]);
  const weekPlanned = week ? week.filter((day) => day.card).length : 0;
  // «В плане · 18 дек» on each card that stands in the plan of this account.
  const places = useMemo(() => (plan ? planPlaces(plan.slots, account, now) : new Map()), [plan, account, now]);

  const usedTypes = useMemo(() => {
    const ids = new Set(scoped.map((card) => card.type_id));
    return types.filter((type) => ids.has(type.id));
  }, [scoped, types]);

  const inSection = useMemo(
    () =>
      scoped.filter((card) => {
        if (section === "new") return inWork(card) && isNewReel(card, now);
        return section ? stateOf(card) === section : inWork(card);
      }),
    [scoped, stateOf, inWork, section, now]
  );

  const passes = useCallback((card: ContentCard, value: Show) => (value === "new" ? isNewReel(card, now) : value === "posted" ? Boolean(card.published_at) : value === "waiting" ? !card.published_at : true), [now]);

  const visible = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const filtered = inSection.filter((card) => {
      if (!passes(card, show)) return false;
      if (typeId && card.type_id !== typeId) return false;
      if (q && ![card.title, card.project_name, card.room_zone, card.notes].filter(Boolean).join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    return sortReels(filtered, now);
  }, [inSection, passes, show, typeId, deferredQuery, now]);

  /* ---------- Picking reels for the PDF ---------- */

  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const selecting = picking || picked.length > 0;

  useEffect(() => {
    document.body.dataset.selecting = selecting ? "true" : "false";
    return () => {
      delete document.body.dataset.selecting;
    };
  }, [selecting]);

  const togglePick = useCallback((card: ContentCard) => {
    setPicked((prev) => (prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]));
  }, []);

  const stopPicking = useCallback(() => {
    setPicking(false);
    setPicked([]);
  }, []);

  // The file is made on the server and downloads at once (no print dialog).
  const pdf = usePdfDownload();
  const exportPdf = useCallback(async () => {
    if (!picked.length) return;
    // Keep the order the reels are shown in.
    const order = visible.map((card) => card.id).filter((id) => pickedSet.has(id));
    const rest = picked.filter((id) => !order.includes(id));
    if (await pdf.download(`/api/reels/pdf?account=${account}&ids=${[...order, ...rest].join(",")}&v=${Date.now()}`)) stopPicking();
  }, [picked, pickedSet, visible, account, pdf, stopPicking]);

  /* ---------- Changes: shown at once, rolled back if the server says no ---------- */

  const patch = useCallback((id: string, change: Partial<ContentCard>) => {
    setItems((prev) => prev.map((card) => (card.id === id ? { ...card, ...change } : card)));
  }, []);

  const run = useCallback(
    async (card: ContentCard, change: Partial<ContentCard>, action: () => Promise<{ ok: boolean; message: string }>, success?: string) => {
      patch(card.id, change);
      const result = await action();
      if (result.ok) {
        if (success) toast.push({ title: success });
        return true;
      }
      if (preview) {
        toast.push({ title: "Локальный просмотр", description: "Изменение видно только у тебя и не сохраняется." });
        return false;
      }
      patch(card.id, card);
      toast.push({ title: "Не получилось", description: result.message });
      return false;
    },
    [patch, preview, toast]
  );

  const togglePublished = useCallback(
    (card: ContentCard) => {
      const next = !card.published_at;
      run(card, { published_at: next ? new Date().toISOString() : null }, () => setReelPublishedAction(card.id, next), next ? "Отмечено: опубликован" : "Отметка снята");
    },
    [run]
  );

  const setState = useCallback(
    (card: ContentCard, state: ReelState) => {
      const from = stateOf(card);
      if (from === state) return;
      // Without sign-in a reel moves between «Готов», «Пробный режим», «Креативы» and «Отложенные», not to or from the trash.
      if (!editable && (state === "trash" || from === "trash")) return;
      const save = () => (state === "trash" || editable ? setReelStateAction(card.id, state) : setReelPlaceAction(card.id, state));
      run(card, reelStateChange(card, state, statuses), save, stateMessage(state, from, Boolean(card.published_at)));
    },
    [run, stateOf, statuses, editable]
  );

  const actions: ReelActions = useMemo(
    () => ({
      togglePublished,
      setState,
      edit: (card) => {
        setOpenId(null);
        setEditing({ card });
      },
      togglePinned: (card) => run(card, { is_pinned: !card.is_pinned }, () => toggleCardPinnedAction(formData({ id: card.id, is_pinned: String(card.is_pinned) }))),
      toggleHidden: (card) => run(card, { is_hidden: !card.is_hidden }, () => toggleCardHiddenAction(formData({ id: card.id, is_hidden: String(card.is_hidden) }))),
      duplicate: async (card) => {
        const result = await duplicateCardAction(formData({ id: card.id }));
        toast.push({ title: result.ok ? "Копия создана" : "Не получилось", description: result.ok ? undefined : result.message });
        if (result.ok) router.refresh();
      },
      remove: async (card) => {
        setOpenId(null);
        const result = await deleteCardAction(formData({ id: card.id }));
        if (result.ok) setItems((prev) => prev.filter((item) => item.id !== card.id));
        toast.push({ title: result.ok ? "Удалено" : "Не получилось", description: result.ok ? undefined : result.message });
      },
      setRef: (card, url) => run(card, { ref_url: url || null }, () => setReelRefAction(card.id, url), url ? "Ссылка на REF сохранена" : "Ссылка на REF убрана"),
      copy: (text, label) => {
        navigator.clipboard?.writeText(text).then(
          () => toast.push({ title: label }),
          () => toast.push({ title: "Не получилось скопировать" })
        );
      }
    }),
    [togglePublished, setState, run, router, toast]
  );

  const openCard = useCallback((card: ContentCard) => {
    setOpenId(card.id);
    setLastOpenId(card.id);
  }, []);
  const viewerId = openId ?? lastOpenId;
  const viewed = viewerId ? items.find((card) => card.id === viewerId) ?? null : null;
  const filtersOn = show !== "all" || Boolean(typeId) || Boolean(query);

  /**
   * Opens a tile: the address changes, the page itself stays (no waiting).
   * Tapping the open tile again does not close it: «‹ Все ролики» leads back.
   */
  const tilesRef = useRef<HTMLElement>(null);
  const openSection = (next: ReelSection | null, scroll = true) => {
    const target = next;
    if (target && target === section) {
      if (scroll) tilesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const path = reelSectionPath(target, editable);
    window.history.pushState(null, "", target ? `${path}?${ACCOUNT_PARAM}=${accountToParam(account)}` : path);
    setTypeId("");
    setQuery("");
    if (target && scroll) tilesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // Carousels put into «Креативы» / «Отложенные» on the Carousels page stand there too, as their own group.
  const asideCarousels = useMemo(() => shelvedCarousels.filter((carousel) => carousel.project_key === account && carouselShelf(carousel)), [shelvedCarousels, account]);
  const carouselsIn = useCallback((place: ReelSection | null) => asideCarousels.filter((carousel) => carouselShelf(carousel) === place), [asideCarousels]);
  const shownCarousels = section === "creative" || section === "postponed" ? carouselsIn(section) : [];
  const placeCount = (place: ReelSection) => counts[place] + (place === "creative" || place === "postponed" ? carouselsIn(place).length : 0);
  // «Другое» opens where something is: Креативы, then Отложенные, then the trash.
  const otherTotal = counts.creative + counts.postponed + counts.trash + asideCarousels.length;
  const openOther = () => openSection(isOtherSection(section) ? section : OTHER_SECTIONS.find((item) => placeCount(item)) ?? "creative");

  const setShow = (next: Show) => {
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete(SHOW_PARAM);
    else url.searchParams.set(SHOW_PARAM, next);
    url.searchParams.set(ACCOUNT_PARAM, accountToParam(account));
    window.history.replaceState(null, "", url);
  };

  const link = `${reelSectionPath(section, false)}?${ACCOUNT_PARAM}=${accountToParam(account)}${show === "all" ? "" : `&${SHOW_PARAM}=${show}`}`;

  useEffect(() => {
    document.title = section ? `${REEL_SECTION_TITLE[section]} · Рилс ${ACCOUNT_LABEL[account]} · NOBÉL` : "NOBÉL · Контент";
  }, [section, account]);

  const summary =
    counts.all === 0
      ? "роликов пока нет"
      : [counts.new ? `${counts.new} ${plural(counts.new, "новый", "новых", "новых")}` : null, counts.trial ? `${counts.trial} в пробном` : null].filter(Boolean).join(", ") ||
        `${counts.all} ${plural(counts.all, "ролик", "ролика", "роликов")}`;

  return (
    <main className="page-shell pb-24 pt-6 sm:pt-10">
      <Atmosphere image={newestCover} blobs={false} />

      {/* ---------- Hero ---------- */}
      <section className={cn("grid items-end gap-6", week && "lg:grid-cols-[minmax(0,1fr)_540px]")}>
        <div>
          <div className="rv flex items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]" style={{ "--i": 1 } as React.CSSProperties}>
            <span className="dot-live" />
            {todayLabel}
          </div>
          <h1 className="display rv mt-3 text-[38px] sm:mt-4 sm:text-[68px]" style={{ "--i": 2 } as React.CSSProperties}>
            {section ? REEL_SECTION_TITLE[section] : `Рилс ${ACCOUNT_LABEL[account]}`}
            <span className="display-sub mt-1 text-[26px] tracking-[-0.035em] sm:text-[56px] sm:tracking-[-0.045em]">
              {section
                ? `Рилс ${ACCOUNT_LABEL[account]} · ${counts[section]} ${plural(counts[section], "ролик", "ролика", "роликов")}${shownCarousels.length ? ` · ${shownCarousels.length} ${plural(shownCarousels.length, "карусель", "карусели", "каруселей")}` : ""}`
                : summary}
            </span>
          </h1>
          {editable ? (
            <div className="rv mt-7 hidden flex-wrap gap-2.5 sm:flex" style={{ "--i": 3 } as React.CSSProperties}>
              <button type="button" onClick={() => setEditing({ card: null })} className="wine inline-flex h-12 items-center gap-2 rounded-full px-5 text-[14px] font-medium transition active:scale-95">
                <Plus className="h-[18px] w-[18px]" /> Добавить ролик
              </button>
            </div>
          ) : null}
        </div>

        {week ? (
          <div className="glass noise rv hidden rounded-[36px] p-[22px] lg:block" style={{ "--i": 3 } as React.CSSProperties}>
            <Link href={editable ? "/admin/plan" : "/plan"} className="group flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[rgba(18,17,19,.05)]">
                <CalendarDays className="h-[17px] w-[17px]" strokeWidth={1.6} />
              </span>
              <span className="leading-tight">
                <span className="block text-[15px] font-medium">Эта неделя</span>
                <span className="block text-[12px] text-[var(--ink-soft)]">
                  {weekPlanned} из {week.length} дней запланированы
                </span>
              </span>
              <span className="icon-btn ml-auto h-9 w-9">
                <ArrowUpRight className="arrow-turn h-4 w-4" />
              </span>
            </Link>
            <div className="mt-[18px] grid grid-cols-5 gap-2">
              {week.map((day) => (
                <div key={day.iso} className="group/day min-w-0">
                  <div className="mb-2 flex items-center justify-between whitespace-nowrap text-[12px] text-[var(--ink-soft)]">
                    <b className={cn("font-medium text-[var(--ink)]", day.today && "wine rounded-full px-2 py-px text-white")}>{day.label}</b>
                    {day.today ? <span>сегодня</span> : null}
                  </div>
                  {day.card ? (
                    <div className={cn("relative aspect-[4/5] overflow-hidden rounded-2xl", day.today && "outline outline-2 outline-offset-[3px] outline-[var(--wine)]")}>
                      <ReelCover src={day.card.thumbnail_url} alt={day.card.title} className="absolute inset-0" imgClassName="transition-transform duration-700 group-hover/day:scale-[1.06]" />
                      <PublishedLight card={day.card} size="sm" className="absolute right-2 top-2" />
                      <div className="frost absolute inset-x-1.5 bottom-1.5 truncate rounded-[10px] px-2 py-1.5 text-[11px] font-medium">{day.card.title}</div>
                    </div>
                  ) : (
                    <div className="grid aspect-[4/5] place-items-center rounded-2xl border border-dashed border-[rgba(18,17,19,.15)] bg-[repeating-linear-gradient(135deg,rgba(18,17,19,.035)_0_6px,transparent_6px_12px)] text-[12px] text-[var(--ink-faint)]">
                      свободно
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* ---------- Tiles ---------- */}
      <section ref={tilesRef} aria-label="Разделы" className="mt-6 grid scroll-mt-4 grid-cols-2 gap-2.5 sm:gap-4 md:scroll-mt-24 lg:grid-cols-4">
        <Tile className="t-wine" active={section === "new"} onClick={() => openSection("new")} index={4}>
          <TileHead dark icon={<Sparkles className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="Новые" sub={`за ${NEW_FOR_DAYS} дней`} />
          <div>
            <Big dark value={counts.new} unit={<>идут<br />первыми</>} />
            <div className="mt-2.5 grid grid-cols-7 gap-1 sm:mt-3.5 sm:grid-cols-[repeat(14,minmax(0,1fr))] sm:gap-[5px]">
              {addedByDay.map((on, index) => (
                <i
                  key={index}
                  className={cn("aspect-square rounded-full", index < 7 && "hidden sm:block", on ? "bg-white shadow-[0_0_10px_rgba(255,210,220,.9)] [animation:twinkle_2.6s_ease-in-out_infinite]" : "bg-white/[.16]")}
                  style={on ? { animationDelay: `${(index % 4) * 0.4}s` } : undefined}
                />
              ))}
            </div>
          </div>
        </Tile>

        <Tile className="t-green" active={section === "ready"} onClick={() => openSection("ready")} index={5}>
          <TileHead icon={<CircleCheck className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="Готовы" sub="к публикации" />
          <div>
            <Big value={readyWaiting} unit={<>{plural(readyWaiting, "ролик", "ролика", "роликов")}<br />ждут</>} />
            {/* Own row under the number (like the other tiles), so a 3-digit count can't push it out. */}
            <div className="mt-2.5 sm:mt-3" title={`Опубликовано ${publishedCount} из ${counts.ready}`}>
              <div className="h-1.5 overflow-hidden rounded-full bg-[rgba(18,17,19,.1)] sm:h-2">
                <i className="block h-full origin-left rounded-full bg-[image:var(--pub-grad)] transition-[width] duration-700" style={{ width: `${publishedShare * 100}%` }} />
              </div>
              <div className="mt-1.5 truncate text-[11px] text-[var(--ink-soft)] sm:text-[12px]">выложено {publishedCount} из {counts.ready}</div>
            </div>
          </div>
        </Tile>

        <Tile className="t-peach" active={section === "trial"} onClick={() => openSection("trial")} index={6}>
          <TileHead
            icon={<FlaskConical className="h-[17px] w-[17px]" strokeWidth={1.6} />}
            title="Пробный режим"
            sub={counts.trial ? `выложено пробно: ${trialPosted} из ${counts.trial}` : "тестируем"}
          />
          <div>
            <Big value={counts.trial} unit={plural(counts.trial, "ролик", "ролика", "роликов")} />
            {/* Own row under the number, so a 3-digit count never slides under the covers. */}
            {trialCovers.length ? (
              <div className="mt-2 hidden -space-x-2.5 sm:flex">
                {trialCovers.map((card, index) => (
                  <ReelCover
                    key={card.id}
                    src={card.thumbnail_url}
                    alt=""
                    className="h-9 w-7 rounded-lg shadow-[0_0_0_2px_rgba(255,255,255,.8),0_6px_14px_-6px_rgba(0,0,0,.4)] [animation:rise_.7s_var(--spring)_both]"
                    imgClassName=""
                  />
                ))}
              </div>
            ) : null}
          </div>
        </Tile>

        <Tile className="t-glass" active={isOtherSection(section)} onClick={openOther} index={7}>
          <TileHead icon={<Layers className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="Другое" sub={otherTotal ? `${otherTotal} вне работы` : "вне работы"} />
          {/* What is inside, so there is no need to open it to know. */}
          <div className="grid gap-0.5 sm:gap-1">
            {OTHER_SECTIONS.map((item) => (
              <div key={item} className={cn("flex items-center gap-2 text-[12.5px] leading-[22px] sm:text-[14px] sm:leading-[26px]", !placeCount(item) && "text-[var(--ink-faint)]")}>
                <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: reelStateMeta(item).color, opacity: placeCount(item) ? 1 : 0.45 }} />
                <span className="min-w-0 flex-1 truncate">{REEL_SECTION_TITLE[item]}</span>
                <span className="font-medium tabular-nums">{placeCount(item)}</span>
              </div>
            ))}
          </div>
        </Tile>
      </section>

      {/* ---------- Feed ---------- */}
      <section className="mt-8 sm:mt-12">
        <div className="rv flex flex-wrap items-center gap-3" style={{ "--i": 8 } as React.CSSProperties}>
          <h2 className="whitespace-nowrap text-[24px] font-medium tracking-[-0.035em] sm:text-[28px]">
            {section === "ready" ? <>Готовы<span className="hidden sm:inline"> к публикации</span></> : section ? REEL_SECTION_TITLE[section] : "Все ролики"} <span className="font-normal text-[var(--ink-faint)]">{visible.length}</span>
          </h2>

          <div className="no-scrollbar order-3 -mx-4 flex w-[calc(100%+2rem)] items-center gap-1.5 overflow-x-auto px-4 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:mx-0 lg:w-full lg:px-0">
            {section ? (
              <button type="button" className="chip !pl-2.5" onClick={() => openSection(null)}>
                <ChevronLeft className="h-4 w-4" /> Все ролики
              </button>
            ) : null}
            {section && (showOptions.length > 1 || isOtherSection(section)) ? <span className="mx-1 h-6 w-px shrink-0 bg-[var(--hair-strong)]" /> : null}
            {isOtherSection(section)
              ? OTHER_SECTIONS.map((item) => (
                  <button key={item} type="button" className="chip" data-active={section === item} aria-pressed={section === item} onClick={() => openSection(item, false)}>
                    <span className="h-[7px] w-[7px] rounded-full" style={{ background: reelStateMeta(item).color }} />
                    {REEL_SECTION_TITLE[item]}
                    <span className="chip-count">{placeCount(item)}</span>
                  </button>
                ))
              : null}
            {showOptions.length > 1
              ? showOptions.map((value) => (
                  <button key={value} type="button" className="chip" data-active={show === value} aria-pressed={show === value} onClick={() => setShow(value)}>
                    {SHOW_LABEL[value]}
                    <span className="chip-count">{inSection.filter((card) => passes(card, value)).length}</span>
                  </button>
                ))
              : null}
            {usedTypes.length > 1 ? (
              <select value={typeId} onChange={(event) => setTypeId(event.target.value)} className="chip shrink-0 appearance-none pr-4" aria-label="Формат">
                <option value="">Все форматы</option>
                {usedTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.title}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-2">
            {section ? (
              <CopyLinkButton
                path={link}
                label=""
                title={`Скопировать ссылку: ${REEL_SECTION_TITLE[section]}`}
                message="Ссылка скопирована"
                className="h-10 w-10 bg-white/80 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] transition hover:bg-white active:scale-95 sm:h-11 sm:w-11"
              />
            ) : null}
            <label className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[var(--ink-faint)]" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск" className="field h-11 w-56 rounded-full bg-white/80 pl-11 xl:w-60" type="search" />
            </label>
            {editable ? (
              <button type="button" onClick={() => setEditing({ card: null })} className="wine grid h-10 w-10 place-items-center rounded-full sm:hidden" aria-label="Добавить ролик">
                <Plus className="h-5 w-5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => (selecting ? stopPicking() : setPicking(true))}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-all sm:h-11 sm:px-[18px] sm:text-[14px]",
                selecting ? "bg-[var(--ink)] text-white" : "bg-white/80 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)]"
              )}
            >
              <CircleCheck className="h-4 w-4" strokeWidth={1.8} />
              {selecting ? "Отмена" : "Выбрать"}
            </button>
          </div>

          <label className="relative order-4 w-full sm:hidden">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск" className="field h-11 rounded-full bg-white/80 pl-11" type="search" />
          </label>
        </div>

        {visible.length ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 2xl:grid-cols-5">
            {visible.map((card, index) => (
              <ReelCard
                key={card.id}
                card={card}
                state={stateOf(card)}
                planned={places.get(card.id)}
                editable={editable}
                index={index}
                picked={pickedSet.has(card.id)}
                picking={selecting}
                onOpen={openCard}
                onPick={togglePick}
                onTogglePublished={togglePublished}
              />
            ))}
          </div>
        ) : shownCarousels.length && !filtersOn ? null : (
          <div className="mt-16 grid place-items-center text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-white/70 text-[var(--ink-faint)]">
              <ImageOff className="h-6 w-6" strokeWidth={1.5} />
            </span>
            <div className="display mt-4 text-[28px]">Здесь пока пусто</div>
            <p className="mt-2 max-w-sm text-[14px] text-[var(--ink-soft)]">
              {filtersOn
                ? "Под эти фильтры ничего не подходит."
                : section === "creative" || section === "postponed"
                  ? `Сюда можно перенести любой ролик: открой его и нажми «${section === "creative" ? "В креативы" : "Отложить"}».`
                  : section
                    ? "В этом разделе нет роликов."
                    : "Роликов в этом аккаунте ещё нет."}
            </p>
          </div>
        )}
      </section>

      {/* ---------- Carousels put into the same place, a group of their own ---------- */}
      {shownCarousels.length ? (
        <section className={cn("rv", visible.length ? "mt-10 sm:mt-14" : "mt-6 sm:mt-8")} style={{ "--i": 9 } as React.CSSProperties}>
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/70 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)]">
              <GalleryHorizontalEnd className="h-4 w-4" strokeWidth={1.7} />
            </span>
            <h3 className="whitespace-nowrap text-[20px] font-medium tracking-[-0.03em] sm:text-[22px]">
              Карусели <span className="font-normal text-[var(--ink-faint)]">{shownCarousels.length}</span>
            </h3>
            <span className="hidden truncate text-[13px] text-[var(--ink-soft)] sm:inline">— System Carousels, перенесённые в «{REEL_SECTION_TITLE[section as ReelSection]}»</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 2xl:grid-cols-5">
            {shownCarousels.map((carousel) => (
              <Link
                key={carousel.id}
                href={`${editable ? "/admin" : ""}/carousels?${ACCOUNT_PARAM}=${accountToParam(account)}&place=${carouselShelf(carousel)}&open=${carousel.id}`}
                className="group relative block aspect-[4/5.6] overflow-hidden rounded-[22px] bg-[var(--paper-deep)] shadow-[var(--shadow-1)] transition-[transform,box-shadow] duration-500 [transition-timing-function:var(--spring)] hover:-translate-y-1 hover:shadow-[var(--shadow-2)] sm:aspect-[4/5] sm:rounded-[28px]"
              >
                <CarouselCover src={carousel.cover_url} alt={carousel.title} className="absolute inset-0" imgClassName="transition-transform duration-[900ms] group-hover:scale-[1.05]" />
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.2),transparent_26%,transparent_62%,rgba(0,0,0,.25))]" />
                <span className="frost absolute left-2.5 top-2.5 inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium sm:h-[26px] sm:px-2.5 sm:text-[12px]">
                  <GalleryHorizontalEnd className="h-3 w-3" strokeWidth={2} />
                  Карусель
                </span>
                <div className="frost absolute inset-x-1.5 bottom-1.5 rounded-[16px] px-2.5 pb-2 pt-2.5 sm:inset-x-2 sm:bottom-2 sm:rounded-[20px] sm:px-3.5 sm:py-3">
                  <div className="line-clamp-2 text-[13.5px] font-medium leading-[1.2] tracking-[-0.02em] sm:line-clamp-1 sm:text-[15px] sm:leading-tight">
                    <span className="mr-1.5 tabular-nums text-[var(--ink-soft)]">{formatCarouselNumber(carousel.number)}</span>
                    {carousel.title}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[var(--ink-soft)] sm:text-[12px]">{[carousel.project, slidesLabel(carousel)].filter(Boolean).join(" · ") || "System Carousel"}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* ---------- Selection bar ---------- */}
      <div
        className={cn(
          "no-print fixed inset-x-3 z-40 flex items-center gap-2 rounded-full bg-[linear-gradient(180deg,rgba(28,26,28,.88),rgba(18,17,19,.94))] py-2 pl-5 pr-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_24px_60px_-16px_rgba(18,17,19,.6)] backdrop-blur-xl transition-[transform,opacity] duration-500 [transition-timing-function:var(--spring)] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2",
          selecting ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-[140%] opacity-0"
        )}
        style={{ bottom: "max(16px, calc(env(safe-area-inset-bottom) + 12px))" }}
      >
        <div className="flex items-baseline gap-2 whitespace-nowrap text-[14px] text-white/70">
          <b key={picked.length} className="inline-block text-[22px] font-normal tracking-[-0.03em] text-white [animation:bump_.35s_var(--spring)]">
            {picked.length}
          </b>
          {picked.length ? "выбрано" : "выбери ролики"}
        </div>
        <button type="button" onClick={() => setPicked(visible.map((card) => card.id))} className="ml-2 hidden h-11 rounded-full px-4 text-[14px] text-white/80 transition hover:bg-white/10 hover:text-white sm:block">
          Выбрать все
        </button>
        <button type="button" onClick={stopPicking} className="h-11 rounded-full px-3 text-[14px] text-white/80 transition hover:bg-white/10 hover:text-white sm:px-4">
          Отмена
        </button>
        <button
          type="button"
          disabled={!picked.length || pdf.busy}
          onClick={exportPdf}
          className="wine ml-auto inline-flex h-12 items-center gap-3 whitespace-nowrap rounded-full pl-5 pr-2.5 text-[15px] font-medium transition disabled:opacity-40 sm:ml-1"
        >
          <span>{pdf.busy ? "Готовим…" : <><span className="hidden sm:inline">Скачать </span>PDF</>}</span>
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/20">
            <FileDown className={cn("h-4 w-4", pdf.busy && "animate-pulse")} />
          </span>
        </button>
      </div>

      <ReelViewer
        open={Boolean(openId)}
        card={viewed}
        state={viewed ? stateOf(viewed) : "ready"}
        type={viewed ? typeById.get(viewed.type_id) : undefined}
        editable={editable}
        onClose={() => setOpenId(null)}
        actions={actions}
      />

      {editable && editing ? (
        <ReelEditor
          key={editing.card?.id || "new"}
          open
          card={editing.card}
          account={account}
          statuses={statuses}
          types={types}
          catalogs={catalogs ?? { projects: [], rooms: [], categories: [] }}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
    </main>
  );
}
