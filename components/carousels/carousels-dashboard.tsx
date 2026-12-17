"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { calendarDay, todayDate } from "@/lib/time";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowUpRight, ChevronDown, CircleCheck, ClipboardCopy, FileDown, Flame, GalleryHorizontalEnd, Layers, LayoutGrid, ListFilter, Plus, Search, Send, Settings2, Table2, X } from "lucide-react";
import { ACCOUNT_LABEL, useAccount } from "@/components/account-context";
import { Atmosphere } from "@/components/atmosphere";
import { useCountUp } from "@/components/use-count-up";
import { CarouselPickContext, CarouselStoreContext, type CarouselPick, type CarouselStore } from "@/components/carousels/carousel-context";
import { CarouselBoard } from "@/components/carousels/carousel-board";
import { CarouselCreateDialog, CarouselEditor, CarouselStatusManager } from "@/components/carousels/carousel-editor";
import { ATTENTION_COLOR, CarouselCover, StatusDot, URGENT_COLOR } from "@/components/carousels/carousel-parts";
import { CarouselTable } from "@/components/carousels/carousel-table";
import { CarouselViewer } from "@/components/carousels/carousel-viewer";
import { FeedPostsSection, type FeedPostsData } from "@/components/carousels/feed-posts";
import { useToast } from "@/components/ui/toast";
import {
  CAROUSEL_FLAGS,
  CAROUSEL_SLUG,
  carouselShelf,
  customFlags,
  flagMeta,
  buildSummary,
  formatCarouselNumber,
  hotReasonLabel,
  hotReasons,
  normalizeFlags,
  plural,
  SHELF_TITLE,
  withShelf,
  type CarouselShelf
} from "@/lib/carousels";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { ACCOUNT_PARAM, accountToParam } from "@/lib/sections";
import { cn } from "@/lib/utils";
import { usePdfDownload } from "@/components/use-pdf-download";
import { planPlaces } from "@/lib/plan/placed";
import type { PlanSlots } from "@/lib/plan/board";
import { bigNumberClass } from "@/lib/num-size";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import {
  createCarouselAction,
  deleteCarouselAction,
  deleteCarouselStatusAction,
  moveCarouselStatusAction,
  saveCarouselStatusAction,
  setCarouselMarksAction,
  updateCarouselAction,
  type CarouselPatch
} from "@/lib/supabase/carousel-actions";
import type { CarouselsPageData } from "@/lib/supabase/carousel-data";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CarouselFlag, CarouselRow, CarouselStatusRow } from "@/lib/types";

type ViewMode = "board" | "table";
const VIEW_KEY = "carousels-view";
const STATUS_PARAM = "status";
// Carousels put aside: «Креативы», «Отложенные» and the archive. /carousels?place=creative
const PLACE_PARAM = "place";
type Place = CarouselShelf | "archive";
const PLACES: Array<{ value: Place; title: string; color: string }> = [
  { value: "creative", title: SHELF_TITLE.creative, color: "var(--state-creative)" },
  { value: "postponed", title: SHELF_TITLE.postponed, color: "var(--state-postponed)" },
  { value: "archive", title: "Архив", color: "var(--state-trash)" }
];
const placeOf = (carousel: CarouselRow): Place | null => (carousel.is_archived ? "archive" : carouselShelf(carousel));

const WEEKDAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const DAY = 86_400_000;

function dayStart(value: string | null | undefined) {
  if (!value) return NaN;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day).getTime() : NaN;
}

/* ---------- Stat tiles (same look as on the reels page) ---------- */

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

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-[12px] font-medium text-[var(--ink-soft)]">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

const DRAFTS_OPEN_KEY = "carousels-drafts-open";

/** «Не готовы»: carousels still in work. Folded by default so they don't catch the eye; the choice is remembered. */
function DraftsSection({ carousels, statuses, open, onToggle }: { carousels: CarouselRow[]; statuses: CarouselStatusRow[]; open: boolean; onToggle: () => void }) {
  const toggle = onToggle;
  return (
    <section id="carousel-drafts" className="scroll-mt-24 mt-12 border-t border-[var(--hair)] pt-6 sm:mt-16">
      <button type="button" onClick={toggle} aria-expanded={open} className="group flex w-full items-center gap-3 text-left">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(18,17,19,.05)] text-[var(--ink-soft)]">
          <ChevronDown className={cn("h-4 w-4 transition-transform", open ? "rotate-0" : "-rotate-90")} />
        </span>
        <span className="min-w-0">
          <span className="block text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-soft)] group-hover:text-[var(--ink)] sm:text-[20px]">
            Не готовы <span className="font-normal text-[var(--ink-faint)]">{carousels.length}</span>
          </span>
          <span className="block text-[13px] text-[var(--ink-faint)]">Для нас: System Carousels в разработке. Когда карусель готова, она переезжает наверх.</span>
        </span>
      </button>
      {open ? (
        <div className="mt-5">
          <CarouselBoard carousels={carousels} statuses={statuses} />
        </div>
      ) : null}
    </section>
  );
}

function applyPatch(carousel: CarouselRow, patch: CarouselPatch): CarouselRow {
  const next = { ...carousel, ...patch } as CarouselRow;
  if ("flags" in patch) next.flags = normalizeFlags(patch.flags);
  if (patch.status_id && patch.status_id !== carousel.status_id) next.status_changed_at = new Date().toISOString();
  return next;
}

export function CarouselsDashboard({ data, editable, feed, planSlots }: { data: CarouselsPageData; editable: boolean; feed?: FeedPostsData; planSlots?: PlanSlots }) {
  const router = useRouter();
  // `push` is stable; the toast object itself changes with every toast and would re-render every card.
  const { push: notify } = useToast();
  const { account } = useAccount();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [carousels, setCarousels] = useState(data.carousels);
  const [events, setEvents] = useState(data.events);
  const statuses = data.statuses;
  const [now] = useState(() => new Date());

  useEffect(() => setCarousels(data.carousels), [data.carousels]);
  useEffect(() => setEvents(data.events), [data.events]);

  const [view, setView] = useState<ViewMode>("board");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  // The picked status lives in the address (/carousels?status=ready), so it can be sent as a link.
  const statusParam = useSearchParams().get(STATUS_PARAM);
  const statusFilter = (statusParam && statuses.find((status) => status.slug === statusParam || status.id === statusParam)?.id) || "";
  const placeParam = useSearchParams().get(PLACE_PARAM);
  const place = PLACES.find((item) => item.value === placeParam)?.value ?? null;
  const setPlace = useCallback(
    (next: Place | null) => {
      const url = new URL(window.location.href);
      url.searchParams.delete(STATUS_PARAM);
      if (next) {
        url.searchParams.set(PLACE_PARAM, next);
        url.searchParams.set(ACCOUNT_PARAM, accountToParam(account));
      } else {
        url.searchParams.delete(PLACE_PARAM);
      }
      window.history.replaceState(null, "", url);
    },
    [account]
  );
  const setStatusFilter = useCallback(
    (id: string) => {
      const url = new URL(window.location.href);
      url.searchParams.delete(PLACE_PARAM);
      if (id) {
        url.searchParams.set(STATUS_PARAM, statuses.find((status) => status.id === id)?.slug || id);
        url.searchParams.set(ACCOUNT_PARAM, accountToParam(account));
      } else {
        url.searchParams.delete(STATUS_PARAM);
      }
      window.history.replaceState(null, "", url);
    },
    [statuses, account]
  );
  const [flagFilter, setFlagFilter] = useState<CarouselFlag | "any" | "">("");
  const [projectFilter, setProjectFilter] = useState("");
  const [showPublished, setShowPublished] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  useEffect(() => {
    try {
      setDraftsOpen(window.localStorage.getItem(DRAFTS_OPEN_KEY) === "1");
    } catch {}
  }, []);
  const setDrafts = useCallback((value: boolean) => {
    setDraftsOpen(value);
    try {
      window.localStorage.setItem(DRAFTS_OPEN_KEY, value ? "1" : "0");
    } catch {}
  }, []);
  const showDrafts = () => {
    setDrafts(true);
    window.setTimeout(() => document.getElementById("carousel-drafts")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  const [openId, setOpenId] = useState<string | null>(null);
  const [lastOpenId, setLastOpenId] = useState<string | null>(null);
  // ?open=<id>: a carousel opened from the main page (Креативы / Отложенные). Opened once, then the address is cleaned.
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("open");
    if (!id) return;
    url.searchParams.delete("open");
    window.history.replaceState(null, "", url);
    if (data.carousels.some((carousel) => carousel.id === id)) {
      setOpenId(id);
      setLastOpenId(id);
    }
    // Only on arrival.
  }, []);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [statusesOpen, setStatusesOpen] = useState(false);
  const previewWarned = useRef(false);
  const hotRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_KEY);
    if (saved === "board" || saved === "table") setView(saved);
  }, []);
  useEffect(() => window.localStorage.setItem(VIEW_KEY, view), [view]);

  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses]);
  const publishedStatus = statuses.find((status) => status.slug === CAROUSEL_SLUG.published);

  /* ---------- Changes ---------- */

  // Read the latest list through a ref so `update` (and the store) stay stable between edits.
  const carouselsRef = useRef(carousels);
  carouselsRef.current = carousels;

  const update = useCallback(
    async (id: string, patch: CarouselPatch) => {
      const before = carouselsRef.current.find((item) => item.id === id);
      if (!before) return false;
      setCarousels((current) => current.map((item) => (item.id === id ? applyPatch(item, patch) : item)));

      const statusChanged = patch.status_id && patch.status_id !== before.status_id;
      if (statusChanged) {
        const status = statusById.get(patch.status_id as string);
        setEvents((current) => [
          { id: `local-${Date.now()}`, carousel_id: id, status_id: patch.status_id as string, status_title: status?.title || "", changed_at: new Date().toISOString() },
          ...current
        ]);
      }

      if (data.isPreview) {
        if (!previewWarned.current) {
          previewWarned.current = true;
          notify({ title: "Локальный просмотр", description: "База не подключена, изменения не сохраняются." });
        }
        return true;
      }

      const res = await updateCarouselAction(id, patch);
      if (!res.ok) {
        setCarousels((current) => current.map((item) => (item.id === id ? before : item)));
        notify({ title: "Не сохранилось", description: res.message });
        return false;
      }
      if (res.data) setCarousels((current) => current.map((item) => (item.id === id ? { ...res.data!, flags: normalizeFlags(res.data!.flags) } : item)));
      if (statusChanged) notify({ title: res.message });
      router.refresh();
      return true;
    },
    [data.isPreview, router, statusById, notify]
  );

  // «Опубликована» / «Пробный режим» / «Креативы» / «Отложенные»: like on reels, these work without signing in.
  const marks = useCallback(
    async (carousel: CarouselRow, change: { published?: boolean; trial?: boolean; shelf?: CarouselShelf | null }) => {
      const before = carouselsRef.current.find((item) => item.id === carousel.id);
      if (!before) return false;
      const next: CarouselRow = { ...before };
      if (typeof change.published === "boolean") {
        const status = statuses.find((item) => item.slug === (change.published ? CAROUSEL_SLUG.published : CAROUSEL_SLUG.ready));
        if (status) next.status_id = status.id;
        next.published_at = change.published ? new Date().toISOString().slice(0, 10) : null;
      }
      if (typeof change.trial === "boolean") {
        const flags = before.flags.filter((flag) => flag !== "trial");
        next.flags = normalizeFlags(change.trial ? ["trial", ...flags] : flags);
      }
      if (change.shelf !== undefined) next.flags = withShelf(next.flags, change.shelf);
      setCarousels((current) => current.map((item) => (item.id === carousel.id ? next : item)));

      if (data.isPreview) {
        notify({ title: "Локальный просмотр", description: "База не подключена, изменения не сохраняются." });
        return true;
      }
      const res = await setCarouselMarksAction(carousel.id, change);
      if (!res.ok) {
        setCarousels((current) => current.map((item) => (item.id === carousel.id ? before : item)));
        notify({ title: "Не сохранилось", description: res.message });
        return false;
      }
      if (res.data) setCarousels((current) => current.map((item) => (item.id === carousel.id ? { ...res.data!, flags: normalizeFlags(res.data!.flags) } : item)));
      notify({ title: res.message });
      router.refresh();
      return true;
    },
    [data.isPreview, router, statuses, notify]
  );

  const uploadImage = useCallback(
    async (file: File) => {
      if (!supabase) {
        notify({ title: "Загрузка недоступна", description: "База не подключена. Вставь ссылку на файл в Dropbox." });
        return null;
      }
      const optimized = await optimizeImageForUpload(file, { maxDimension: 2000, quality: 0.84 });
      const ext = optimized.file.type === "image/png" ? "png" : optimized.file.type === "image/webp" ? "webp" : "jpg";
      const path = `carousels/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("thumbnails").upload(path, optimized.file, { upsert: true, contentType: optimized.file.type });
      if (error) {
        notify({ title: "Ошибка загрузки", description: error.message });
        return null;
      }
      return supabase.storage.from("thumbnails").getPublicUrl(path).data.publicUrl;
    },
    [supabase, notify]
  );

  const labels = useMemo(() => customFlags(carousels), [carousels]);

  const planned = useMemo(() => (planSlots ? planPlaces(planSlots, account, now) : undefined), [planSlots, account, now]);

  const store: CarouselStore = useMemo(
    () => ({
      planned,
      editable,
      statuses,
      statusById,
      events,
      labels,
      now,
      update,
      marks,
      open: (carousel) => {
        setOpenId(carousel.id);
        setLastOpenId(carousel.id);
      },
      edit: (carousel) => {
        setOpenId(null);
        setEditId(carousel.id);
      },
      uploadImage
    }),
    [planned, editable, statuses, statusById, events, labels, now, update, marks, uploadImage]
  );

  const createCarousel = async (input: { number: number; title: string; status_id: string }) => {
    const res = await createCarouselAction({ ...input, project_key: account });
    notify({ title: res.ok ? res.message : "Не добавилось", description: res.ok ? `${formatCarouselNumber(input.number)} ${input.title}` : res.message });
    if (res.ok && res.data) {
      setCarousels((current) => [...current, { ...res.data!, flags: [] }]);
      router.refresh();
    }
    return res.ok;
  };

  const deleteCarousel = async (carousel: CarouselRow) => {
    const res = await deleteCarouselAction(carousel.id);
    notify({ title: res.ok ? res.message : "Не удалилось", description: res.ok ? undefined : res.message });
    if (res.ok) {
      setOpenId(null);
      setCarousels((current) => current.filter((item) => item.id !== carousel.id));
      router.refresh();
    }
  };

  const statusResult = (res: { ok: boolean; message: string }) => {
    if (!res.ok) notify({ title: "Не сохранилось", description: res.message });
    else if (res.message) notify({ title: res.message });
    if (res.ok) router.refresh();
    return res.ok;
  };

  /* ---------- Filtering ---------- */

  const scoped = useMemo(() => carousels.filter((carousel) => carousel.project_key === account), [carousels, account]);
  // In work: not archived and not put aside into «Креативы» / «Отложенные».
  const active = useMemo(() => scoped.filter((carousel) => !placeOf(carousel)), [scoped]);
  const placeCounts = useMemo(() => {
    const result: Record<Place, number> = { creative: 0, postponed: 0, archive: 0 };
    for (const carousel of scoped) {
      const where = placeOf(carousel);
      if (where) result[where] += 1;
    }
    return result;
  }, [scoped]);

  const projectOptions = useMemo(
    () => Array.from(new Set(scoped.map((carousel) => carousel.project?.trim()).filter((value): value is string => Boolean(value)))).sort((a, b) => a.localeCompare(b)),
    [scoped]
  );

  const filtered = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return scoped
      .filter((carousel) => {
        const where = placeOf(carousel);
        if (place) return where === place;
        return !where || (where === "archive" && showArchived);
      })
      .filter((carousel) => (place || showPublished || statusFilter === publishedStatus?.id ? true : carousel.status_id !== publishedStatus?.id))
      .filter((carousel) => (statusFilter ? carousel.status_id === statusFilter : true))
      .filter((carousel) => (flagFilter === "any" ? carousel.flags.length > 0 : flagFilter ? carousel.flags.includes(flagFilter) : true))
      .filter((carousel) => (projectFilter ? (carousel.project || "").trim() === projectFilter : true))
      .filter((carousel) => {
        if (!query) return true;
        if (/^\d+$/.test(query)) return formatCarouselNumber(carousel.number).includes(query);
        return carousel.title.toLowerCase().includes(query) || (carousel.project || "").toLowerCase().includes(query);
      })
      .sort((a, b) => a.number - b.number);
  }, [scoped, deferredSearch, statusFilter, flagFilter, projectFilter, showPublished, showArchived, publishedStatus?.id, place]);

  // System Carousels shows only finished work («Готово», «Опубликовано»). Everything else («Не готово»)
  // is our kitchen: it lives in a folded block at the very bottom of the page.
  const isDraftStatus = useCallback(
    (statusId: string) => {
      const slug = statusById.get(statusId)?.slug;
      return slug !== CAROUSEL_SLUG.ready && slug !== CAROUSEL_SLUG.published;
    },
    [statusById]
  );
  // Put-aside carousels are shown all together, whatever their status.
  const shown = useMemo(() => (place ? filtered : filtered.filter((carousel) => !isDraftStatus(carousel.status_id))), [filtered, isDraftStatus, place]);
  const drafts = useMemo(() => (place ? [] : filtered.filter((carousel) => isDraftStatus(carousel.status_id))), [filtered, isDraftStatus, place]);
  const draftStatuses = useMemo(() => statuses.filter((status) => isDraftStatus(status.id)), [statuses, isDraftStatus]);

  const boardStatuses = useMemo(() => {
    if (place) return statuses.filter((status) => shown.some((carousel) => carousel.status_id === status.id));
    if (statusFilter) return statuses.filter((status) => status.id === statusFilter);
    return statuses.filter((status) => !isDraftStatus(status.id) && (showPublished || status.id !== publishedStatus?.id));
  }, [statuses, statusFilter, showPublished, publishedStatus?.id, isDraftStatus, place, shown]);

  // Statuses that have carousels come first, empty ones go to the end of the chip row.
  const counters = useMemo(() => {
    const list = statuses.map((status) => ({ status, count: active.filter((carousel) => carousel.status_id === status.id).length }));
    return [...list.filter((item) => item.count), ...list.filter((item) => !item.count)];
  }, [statuses, active]);

  const hot = useMemo(
    () =>
      active
        .filter((carousel) => !isDraftStatus(carousel.status_id))
        .map((carousel) => ({ carousel, reasons: hotReasons(carousel, statusById.get(carousel.status_id), now) }))
        .filter((item) => item.reasons.length)
        .sort((a, b) => Number(b.reasons.includes("urgent")) - Number(a.reasons.includes("urgent")) || a.carousel.number - b.carousel.number),
    [active, statusById, now, isDraftStatus]
  );

  const filtersActive = Boolean(search || statusFilter || flagFilter || projectFilter || showPublished || showArchived);
  const resetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setPlace(null);
    setFlagFilter("");
    setProjectFilter("");
    setShowPublished(false);
    setShowArchived(false);
  };

  const copySummary = async () => {
    const text = buildSummary(active, statuses);
    if (!text) {
      notify({ title: "Нечего копировать", description: "Пока нет каруселей в разработке." });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify({ title: "Сводка скопирована", description: "Вставь её в Telegram." });
    } catch {
      window.prompt("Скопируй сводку:", text);
    }
  };

  const nextNumber = useMemo(() => Math.max(0, ...scoped.map((carousel) => carousel.number)) + 1, [scoped]);
  const viewerId = openId ?? lastOpenId;
  const openCarousel = viewerId ? carousels.find((carousel) => carousel.id === viewerId) ?? null : null;
  const editCarousel = carousels.find((carousel) => carousel.id === editId) ?? null;
  const closeViewer = useCallback(() => setOpenId(null), []);
  const closeEditor = useCallback(() => setEditId(null), []);

  const inWork = active.filter((carousel) => carousel.status_id !== publishedStatus?.id).length;
  const readyStatus = statuses.find((status) => status.slug === CAROUSEL_SLUG.ready);
  const readyCount = readyStatus ? active.filter((carousel) => carousel.status_id === readyStatus.id).length : 0;
  const extraFilters = Number(Boolean(flagFilter)) + Number(Boolean(projectFilter)) + Number(showPublished) + Number(showArchived);
  const publishedCount = publishedStatus ? active.filter((carousel) => carousel.status_id === publishedStatus.id).length : 0;
  const publishedShare = active.length ? publishedCount / active.length : 0;
  const readyCovers = readyStatus ? active.filter((carousel) => carousel.status_id === readyStatus.id && carousel.cover_url).slice(0, 3) : [];
  const hotCount = {
    urgent: hot.filter((item) => item.reasons.includes("urgent")).length,
    stuck: hot.filter((item) => item.reasons.includes("stuck")).length,
    week: hot.filter((item) => item.reasons.includes("publish_this_week")).length
  };

  const todayParts = calendarDay(now);
  const todayLabel = todayParts ? `${WEEKDAYS[todayParts.weekday]}, ${todayParts.day} ${MONTHS_GEN[todayParts.month]}` : "";

  // Carousels created in each of the last 14 days (the dots on the first tile).
  const createdByDay = useMemo(() => {
    const days = Array.from({ length: 14 }, () => false);
    const today = todayDate(now).getTime();
    for (const carousel of active) {
      const age = Math.round((today - dayStart(carousel.created_on)) / DAY);
      if (age >= 0 && age < 14) days[13 - age] = true;
    }
    return days;
  }, [active, now]);

  const newestCover = useMemo(() => {
    const newest = [...active].filter((carousel) => carousel.cover_url).sort((a, b) => b.number - a.number)[0];
    return newest?.cover_url ? resolveCardPreviewUrl(newest.cover_url, { variant: "canvas-512" }) : null;
  }, [active]);

  /* ---------- Picking carousels for the PDF ---------- */

  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const selecting = picking || picked.length > 0;

  useEffect(() => {
    document.body.dataset.selecting = selecting ? "true" : "false";
    return () => {
      delete document.body.dataset.selecting;
    };
  }, [selecting]);

  const togglePick = useCallback((id: string) => {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }, []);

  const stopPicking = useCallback(() => {
    setPicking(false);
    setPicked([]);
  }, []);

  const pick: CarouselPick = useMemo(() => ({ picking: selecting, picked: pickedSet, toggle: togglePick }), [selecting, pickedSet, togglePick]);

  // The file is made on the server and downloads at once (no print dialog).
  const pdf = usePdfDownload();
  const exportPdf = async () => {
    if (!picked.length) return;
    // Keep the order they are shown in: by status column, then by number.
    const statusOrder = new Map(statuses.map((status, index) => [status.id, index]));
    const order = [...filtered]
      .filter((carousel) => pickedSet.has(carousel.id))
      .sort((a, b) => (statusOrder.get(a.status_id) ?? 999) - (statusOrder.get(b.status_id) ?? 999) || a.number - b.number)
      .map((carousel) => carousel.id);
    const rest = picked.filter((id) => !order.includes(id));
    if (await pdf.download(`/api/carousels/pdf?account=${account}&ids=${[...order, ...rest].join(",")}&v=${Date.now()}`)) stopPicking();
  };

  const summary =
    active.length === 0
      ? "каруселей пока нет"
      : [`${inWork} в разработке`, readyCount ? `${readyCount} ${plural(readyCount, "готова", "готовы", "готовы")}` : null].filter(Boolean).join(", ");

  const pipeline = counters.filter((item) => item.count);
  const statusFilterTitle = place ? PLACES.find((item) => item.value === place)?.title : statusFilter ? statusById.get(statusFilter)?.title : null;


  /* ---------- Render ---------- */

  if (data.setupNeeded) {
    return (
      <main className="page-shell pb-24 pt-6 sm:pt-10">
        <h1 className="display rv text-[38px] sm:text-[68px]" style={{ "--i": 1 } as React.CSSProperties}>
          Карусели
          <span className="display-sub mt-1 text-[26px] sm:text-[44px]">раздел ещё не подключён</span>
        </h1>
        <div className="glass noise rv mt-8 max-w-2xl rounded-[30px] p-6 sm:p-8" style={{ "--i": 2 } as React.CSSProperties}>
          <div className="flex items-start gap-3">
            <span className="wine grid h-10 w-10 shrink-0 place-items-center rounded-full">
              <AlertTriangle className="h-[18px] w-[18px]" />
            </span>
            <p className="text-[15px] leading-relaxed text-[var(--ink-soft)]">
              В Supabase нужно один раз выполнить файл <b className="font-medium text-[var(--ink)]">supabase/add-carousels.sql</b> (SQL Editor → вставить → Run). После этого здесь появятся карусели.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <CarouselStoreContext.Provider value={store}>
      <CarouselPickContext.Provider value={pick}>
        <main className="page-shell pb-24 pt-6 sm:pt-10">
          <Atmosphere image={newestCover} blobs={false} />

          {/* ---------- Hero ---------- */}
          <section className={cn("grid items-end gap-6", pipeline.length > 0 && "lg:grid-cols-[minmax(0,1fr)_500px]")}>
            <div>
              <div className="rv flex flex-wrap items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]" style={{ "--i": 1 } as React.CSSProperties}>
                <span className="dot-live" />
                {todayLabel}
                {data.isPreview ? <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[12px] font-normal text-[var(--ink-soft)]">просмотр без базы · изменения не сохраняются</span> : null}
              </div>
              <h1 className="display rv mt-3 text-[38px] sm:mt-4 sm:text-[68px]" style={{ "--i": 2 } as React.CSSProperties}>
                Карусели {ACCOUNT_LABEL[account]}
                <span className="display-sub mt-1 text-[26px] tracking-[-0.035em] sm:text-[68px] sm:tracking-[-0.045em]">{summary}</span>
              </h1>
              <div className="rv mt-6 flex flex-wrap gap-2 sm:mt-7 sm:gap-2.5" style={{ "--i": 3 } as React.CSSProperties}>
                <button
                  type="button"
                  onClick={copySummary}
                  title="Скопировать короткую сводку для Telegram"
                  className="group inline-flex h-11 items-center gap-2.5 rounded-full bg-[var(--ink)] pl-4 pr-1.5 text-[14px] font-medium text-white transition active:scale-95 sm:h-12 sm:pl-5 sm:pr-2"
                >
                  <ClipboardCopy className="h-4 w-4" /> Сводка для Telegram
                  <span className="wine grid h-8 w-8 place-items-center rounded-full">
                    <ArrowUpRight className="arrow-turn h-4 w-4" />
                  </span>
                </button>
                {editable ? (
                  <>
                    <button type="button" onClick={() => setCreateOpen(true)} className="wine inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-medium transition active:scale-95 sm:h-12">
                      <Plus className="h-[18px] w-[18px]" /> Добавить карусель
                    </button>
                    <button type="button" onClick={() => setStatusesOpen(true)} className="icon-btn h-11 w-11 sm:h-12 sm:w-12" title="Статусы: названия, цвета, порядок" aria-label="Статусы">
                      <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.7} />
                    </button>
                  </>
                ) : null}
              </div>
            </div>

            {pipeline.length ? (
              <div className="glass noise rv hidden rounded-[36px] p-[22px] lg:block" style={{ "--i": 3 } as React.CSSProperties}>
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[rgba(18,17,19,.05)]">
                    <Layers className="h-[17px] w-[17px]" strokeWidth={1.6} />
                  </span>
                  <span className="leading-tight">
                    <span className="block text-[15px] font-medium">Где сейчас карусели</span>
                    <span className="block text-[12px] text-[var(--ink-soft)]">
                      {active.length} {plural(active.length, "карусель", "карусели", "каруселей")} · нажми на статус, чтобы показать только его
                    </span>
                  </span>
                </div>
                <div className="mt-[18px] flex h-3 gap-1 overflow-hidden rounded-full">
                  {pipeline.map(({ status, count }, index) => (
                    <i
                      key={status.id}
                      className="h-full rounded-full [animation:rise_.7s_var(--spring)_both]"
                      style={{ flex: count, background: `linear-gradient(180deg, color-mix(in srgb, ${status.color} 62%, white), color-mix(in srgb, ${status.color} 82%, white))`, animationDelay: `${0.35 + index * 0.08}s` }}
                      title={`${status.title}: ${count}`}
                    />
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-0.5">
                  {pipeline.map(({ status, count }) => (
                    <button
                      key={status.id}
                      type="button"
                      onClick={() => (isDraftStatus(status.id) ? showDrafts() : setStatusFilter(statusFilter === status.id ? "" : status.id))}
                      className={cn("flex h-9 items-center gap-2 rounded-full px-2.5 text-left text-[13px] transition", statusFilter === status.id ? "bg-[var(--ink)] text-white" : "hover:bg-white/70")}
                    >
                      <StatusDot color={status.color} size={7} />
                      <span className="min-w-0 flex-1 truncate">{status.title}</span>
                      <span className={cn("tabular-nums", statusFilter === status.id ? "text-white/70" : "text-[var(--ink-soft)]")}>{count}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* ---------- Tiles ---------- */}
          <section className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-[1.15fr_1fr_1fr_1.2fr]">
            <Tile
              className="t-wine"
              active={false}
              onClick={() => {
                setStatusFilter("");
                setShowPublished(false);
                setShowArchived(false);
              }}
              index={4}
            >
              <TileHead dark icon={<GalleryHorizontalEnd className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="В разработке" sub="всё, что ещё не вышло" />
              <div>
                <Big dark value={inWork} unit={<>{plural(inWork, "карусель", "карусели", "каруселей")}<br />в процессе</>} />
                <div className="mt-2.5 grid grid-cols-7 gap-1 sm:mt-3.5 sm:grid-cols-[repeat(14,minmax(0,1fr))] sm:gap-[5px]" title="Новые карусели за 14 дней">
                  {createdByDay.map((on, index) => (
                    <i
                      key={index}
                      className={cn("aspect-square rounded-full", index < 7 && "hidden sm:block", on ? "bg-white shadow-[0_0_10px_rgba(255,210,220,.9)] [animation:twinkle_2.6s_ease-in-out_infinite]" : "bg-white/[.16]")}
                      style={on ? { animationDelay: `${(index % 4) * 0.4}s` } : undefined}
                    />
                  ))}
                </div>
              </div>
            </Tile>

            <Tile
              className="t-green"
              active={Boolean(readyStatus && statusFilter === readyStatus.id)}
              onClick={() => readyStatus && setStatusFilter(readyStatus.id)}
              index={5}
            >
              <TileHead icon={<CircleCheck className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="Готовы" sub="к публикации" />
              <div className="flex items-end">
                <Big value={readyCount} unit={<>{plural(readyCount, "карусель", "карусели", "каруселей")}<br />ждут</>} />
                {readyCovers.length ? (
                  <div className="mb-1 ml-auto hidden -space-x-3 sm:flex">
                    {readyCovers.map((carousel) => (
                      <CarouselCover
                        key={carousel.id}
                        small
                        src={carousel.cover_url}
                        alt=""
                        className="h-12 !w-10 rounded-xl shadow-[0_0_0_2px_rgba(255,255,255,.8),0_6px_14px_-6px_rgba(0,0,0,.4)] [animation:rise_.7s_var(--spring)_both]"
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            </Tile>

            <Tile className="t-peach" active={false} onClick={() => hotRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })} index={6}>
              <TileHead icon={<Flame className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="Требуют внимания" sub="срочные и застрявшие" />
              <div>
                <Big value={hot.length} unit={plural(hot.length, "карусель", "карусели", "каруселей")} />
                <div className="mt-2.5 hidden flex-wrap gap-1.5 sm:mt-3 sm:flex">
                  {hotCount.urgent ? <span className="rounded-full bg-[linear-gradient(135deg,#c93a44,#e0626a)] px-2.5 py-1 text-[11px] font-medium text-white">срочно · {hotCount.urgent}</span> : null}
                  {hotCount.stuck ? <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-medium">застряли · {hotCount.stuck}</span> : null}
                  {hotCount.week ? <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-medium">на этой неделе · {hotCount.week}</span> : null}
                  {!hot.length ? <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-medium">всё спокойно</span> : null}
                </div>
              </div>
            </Tile>

            <Tile
              className="t-glass"
              active={Boolean(publishedStatus && statusFilter === publishedStatus.id)}
              onClick={() => publishedStatus && setStatusFilter(publishedStatus.id)}
              index={7}
            >
              <TileHead
                icon={<Send className="h-[17px] w-[17px]" strokeWidth={1.6} />}
                title="Опубликовано"
                sub="в этом аккаунте"
                corner={<span className="inline-flex h-[22px] items-center rounded-full bg-[rgba(18,17,19,.06)] px-2 text-[11px] font-semibold">{Math.round(publishedShare * 100)}%</span>}
              />
              <div>
                <Big value={publishedCount} unit={`из ${active.length}`} />
                <div className="mt-2.5 grid grid-cols-10 gap-[3px] sm:mt-3.5 sm:gap-1">
                  {Array.from({ length: 10 }, (_, index) => {
                    const on = index < Math.round(publishedShare * 10);
                    return (
                      <i
                        key={index}
                        className={cn("h-[18px] rounded-md sm:h-7 sm:rounded-lg", on ? "bg-[image:var(--wine-grad)] [animation:rise_.6s_var(--spring)_both]" : "bg-[rgba(18,17,19,.06)]")}
                        style={on ? { animationDelay: `${0.4 + index * 0.07}s` } : undefined}
                      />
                    );
                  })}
                </div>
              </div>
            </Tile>
          </section>

          {/* ---------- Needs attention ---------- */}
          {hot.length ? (
            <section ref={hotRef} className="rv mt-8 scroll-mt-24 sm:mt-10" style={{ "--i": 8 } as React.CSSProperties}>
              <div className="mb-3 flex items-center gap-2.5">
                <span className="wine grid h-8 w-8 shrink-0 place-items-center rounded-full">
                  <Flame className="h-4 w-4" />
                </span>
                <h2 className="whitespace-nowrap text-[20px] font-medium tracking-[-0.03em] sm:text-[22px]">
                  Требуют внимания <span className="font-normal text-[var(--ink-faint)]">{hot.length}</span>
                </h2>
                <span className="hidden truncate text-[13px] text-[var(--ink-soft)] md:inline">— срочные, застрявшие дольше 7 дней и готовые к публикации на этой неделе</span>
              </div>
              <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-3 pt-1 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
                {hot.map(({ carousel, reasons }) => {
                  const status = statusById.get(carousel.status_id);
                  const urgent = reasons.includes("urgent");
                  return (
                    <button
                      key={carousel.id}
                      type="button"
                      onClick={() => (selecting ? togglePick(carousel.id) : store.open(carousel))}
                      className={cn(
                        "glass group flex w-[280px] shrink-0 items-center gap-3 rounded-[24px] p-2 pr-3 text-left transition-[transform,box-shadow] duration-500 [transition-timing-function:var(--spring)] hover:-translate-y-1",
                        pickedSet.has(carousel.id) && "shadow-[0_0_0_3px_var(--bg),0_0_0_5px_var(--wine-2)]"
                      )}
                    >
                      <CarouselCover small src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] !w-12 shrink-0 rounded-[14px]" imgClassName="transition-transform duration-700 group-hover:scale-110" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium tracking-[-0.02em]">
                          <span className="num mr-1.5 tabular-nums">{formatCarouselNumber(carousel.number)}</span>
                          {carousel.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-[var(--ink-soft)]">
                          {status ? <StatusDot color={status.color} size={6} /> : null}
                          {status?.title}
                        </div>
                        <div className="mt-0.5 truncate text-[12px] font-medium" style={{ color: urgent ? URGENT_COLOR : ATTENTION_COLOR }}>
                          {reasons.map((reason) => hotReasonLabel(reason, carousel, now)).join(" · ")}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* ---------- Board ---------- */}
          <section className="mt-8 sm:mt-12">
            <div className="rv flex flex-wrap items-center gap-3" style={{ "--i": 9 } as React.CSSProperties}>
              <h2 className="whitespace-nowrap text-[24px] font-medium tracking-[-0.035em] sm:text-[28px]">
                {statusFilterTitle ? `System Carousels · ${statusFilterTitle}` : "System Carousels"} <span className="font-normal text-[var(--ink-faint)]">{shown.length}</span>
              </h2>

              <div className="no-scrollbar order-3 -mx-4 flex w-[calc(100%+2rem)] items-center gap-1.5 overflow-x-auto px-4 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:mx-0 lg:w-full lg:flex-wrap lg:px-0">
                <button type="button" className="chip" data-active={!statusFilter && !place} onClick={() => setStatusFilter("")}>
                  Все
                </button>
                {/* Empty statuses are left out: there is nothing to show under them. */}
                {counters.filter(({ status, count }) => !isDraftStatus(status.id) && (count || statusFilter === status.id)).map(({ status, count }) => (
                  <button
                    key={status.id}
                    type="button"
                    className="chip"
                    data-active={statusFilter === status.id}
                    onClick={() => setStatusFilter(status.id)}
                  >
                    <StatusDot color={status.color} size={7} />
                    {status.title}
                    <span className="chip-count">{count}</span>
                  </button>
                ))}
                {/* Put aside: Креативы, Отложенные, Архив — each shown once something is there. */}
                {PLACES.some((item) => placeCounts[item.value] || place === item.value) ? <span className="mx-1 h-6 w-px shrink-0 bg-[var(--hair-strong)]" /> : null}
                {PLACES.filter((item) => placeCounts[item.value] || place === item.value).map((item) => (
                  <button key={item.value} type="button" className="chip" data-active={place === item.value} aria-pressed={place === item.value} onClick={() => setPlace(item.value)}>
                    <span className="h-[7px] w-[7px] rounded-full" style={{ background: item.color }} />
                    {item.title}
                    <span className="chip-count">{placeCounts[item.value]}</span>
                  </button>
                ))}
                <span className="mx-1 h-6 w-px shrink-0 bg-[var(--hair-strong)]" />
                <button type="button" className="chip" data-active={moreOpen} aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)}>
                  <ListFilter className="h-4 w-4" />
                  Фильтры
                  {extraFilters ? <span className="chip-count">{extraFilters}</span> : null}
                </button>
                {filtersActive ? (
                  <button type="button" onClick={resetFilters} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">
                    <X className="h-3.5 w-3.5" /> Сбросить
                  </button>
                ) : null}
              </div>

              <div className="ml-auto flex items-center gap-2">
                <label className="relative hidden sm:block">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[var(--ink-faint)]" />
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Номер или название" className="field h-11 w-56 rounded-full bg-white/80 pl-11 xl:w-64" type="search" enterKeyHint="search" />
                </label>
                <div className="seg hidden md:inline-flex" role="radiogroup" aria-label="Вид">
                  {(
                    [
                      { value: "board", label: "Доска", icon: LayoutGrid },
                      { value: "table", label: "Таблица", icon: Table2 }
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={view === option.value}
                      data-active={view === option.value}
                      onClick={() => setView(option.value)}
                      className="inline-flex items-center gap-1.5"
                    >
                      <option.icon className="h-4 w-4" strokeWidth={1.7} />
                      {option.label}
                    </button>
                  ))}
                </div>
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
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Номер или название" className="field h-11 rounded-full bg-white/80 pl-11 !text-[16px]" type="search" enterKeyHint="search" />
              </label>
            </div>

            {moreOpen ? (
              <div className="glass noise mt-4 grid gap-4 rounded-[26px] p-4 [animation:popIn_.4s_var(--spring)_both] sm:grid-cols-2 sm:p-5 lg:grid-cols-[2fr_1.4fr_1fr]">
                <FilterGroup label="Плашки">
                  <button type="button" className="chip h-9" data-active={!flagFilter} onClick={() => setFlagFilter("")}>
                    Все
                  </button>
                  <button type="button" className="chip h-9" data-active={flagFilter === "any"} onClick={() => setFlagFilter(flagFilter === "any" ? "" : "any")}>
                    С любой отметкой
                  </button>
                  {[...CAROUSEL_FLAGS.map((flag) => flag.value), ...labels].map((value) => {
                    const flag = flagMeta(value);
                    return (
                      <button key={value} type="button" className="chip h-9" data-active={flagFilter === value} onClick={() => setFlagFilter(flagFilter === value ? "" : value)}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: flag.color }} />
                        {flag.label}
                      </button>
                    );
                  })}
                </FilterGroup>
                {projectOptions.length ? (
                  <FilterGroup label="Проект">
                    <button type="button" className="chip h-9" data-active={!projectFilter} onClick={() => setProjectFilter("")}>
                      Все
                    </button>
                    {projectOptions.map((project) => (
                      <button key={project} type="button" className="chip h-9" data-active={projectFilter === project} onClick={() => setProjectFilter(projectFilter === project ? "" : project)}>
                        {project}
                      </button>
                    ))}
                  </FilterGroup>
                ) : null}
                <FilterGroup label="Показать ещё">
                  <button type="button" className="chip h-9" data-active={showPublished} onClick={() => setShowPublished((value) => !value)}>
                    Опубликованные
                  </button>
                  <button type="button" className="chip h-9" data-active={showArchived} onClick={() => setShowArchived((value) => !value)}>
                    Архив
                  </button>
                </FilterGroup>
              </div>
            ) : null}

            {filtersActive ? <div className="mt-3 text-[13px] text-[var(--ink-soft)]">Показано {shown.length} из {scoped.filter((carousel) => !isDraftStatus(carousel.status_id)).length}</div> : null}

            <div className="mt-4 sm:mt-6">
              {shown.length ? (
                view === "board" ? (
                  <CarouselBoard carousels={shown} statuses={boardStatuses} />
                ) : (
                  <>
                    <div className="hidden md:block">
                      <CarouselTable carousels={shown} />
                    </div>
                    <div className="md:hidden">
                      <CarouselBoard carousels={shown} statuses={boardStatuses} desktop={false} />
                    </div>
                  </>
                )
              ) : (
                <div className="mt-12 grid place-items-center text-center">
                  <span className="grid h-14 w-14 place-items-center rounded-full bg-white/70 text-[var(--ink-faint)]">
                    <GalleryHorizontalEnd className="h-6 w-6" strokeWidth={1.5} />
                  </span>
                  <div className="display mt-4 text-[28px]">{place ? "Здесь пока пусто" : filtersActive ? "Ничего не нашлось" : scoped.length ? "Готовых пока нет" : "Пока нет каруселей"}</div>
                  <p className="mt-2 text-[14px] text-[var(--ink-soft)]">
                    {place && place !== "archive"
                      ? `Сюда можно перенести любую карусель: открой её и нажми «${place === "creative" ? "В креативы" : "Отложить"}».`
                      : filtersActive ? "Попробуй другой фильтр или нажми «Сбросить»." : scoped.length ? "Те, что в разработке, — в блоке «Не готовы» внизу страницы." : editable ? "Нажми «Добавить карусель», чтобы завести первую." : "Карусели добавляются в режиме правки."}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* ---------- Posts and carousels from the feed (cards of the format «Карусель или пост») ---------- */}
          {feed ? <FeedPostsSection data={feed} editable={editable} /> : null}

          {/* ---------- Not ready yet: our own block, folded, at the very bottom ---------- */}
          {drafts.length ? <DraftsSection carousels={drafts} statuses={draftStatuses} open={draftsOpen} onToggle={() => setDrafts(!draftsOpen)} /> : null}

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
              {picked.length ? "выбрано" : <>выбери<span className="hidden sm:inline"> карусели</span></>}
            </div>
            <button type="button" onClick={() => setPicked(filtered.map((carousel) => carousel.id))} className="ml-2 hidden h-11 rounded-full px-4 text-[14px] text-white/80 transition hover:bg-white/10 hover:text-white sm:block">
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
              <span>
                {pdf.busy ? "Готовим…" : <><span className="hidden sm:inline">Скачать </span>PDF</>}
              </span>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-white/20">
                <FileDown className={cn("h-4 w-4", pdf.busy && "animate-pulse")} />
              </span>
            </button>
          </div>
        </main>

        <CarouselViewer open={Boolean(openId)} carousel={openCarousel} onClose={closeViewer} onDelete={deleteCarousel} />
        {editable ? (
          <>
            <CarouselEditor carousel={editCarousel} onClose={closeEditor} />
            <CarouselCreateDialog open={createOpen} onOpenChange={setCreateOpen} nextNumber={nextNumber} onCreate={createCarousel} />
            <CarouselStatusManager
              open={statusesOpen}
              onOpenChange={setStatusesOpen}
              statuses={statuses}
              onSave={async (input) => statusResult(await saveCarouselStatusAction(input))}
              onMove={async (id, direction) => void statusResult(await moveCarouselStatusAction(id, direction))}
              onDelete={async (id) => void statusResult(await deleteCarouselStatusAction(id))}
            />
          </>
        ) : null}
      </CarouselPickContext.Provider>
    </CarouselStoreContext.Provider>
  );
}
