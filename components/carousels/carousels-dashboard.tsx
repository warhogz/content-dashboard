"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCopy, Flame, LayoutGrid, ListFilter, Plus, Settings2, Table2 } from "lucide-react";
import { useAccount } from "@/components/account-context";
import { CarouselStoreContext, type CarouselStore } from "@/components/carousels/carousel-context";
import { CarouselBoard } from "@/components/carousels/carousel-board";
import { CarouselCreateDialog, CarouselEditor, CarouselStatusManager } from "@/components/carousels/carousel-editor";
import { ATTENTION_COLOR, CarouselCover, StatusDot, URGENT_COLOR } from "@/components/carousels/carousel-parts";
import { CarouselTable } from "@/components/carousels/carousel-table";
import { CarouselViewer } from "@/components/carousels/carousel-viewer";
import { Chip, ChipRow, EmptyNote, PageHead, SearchField, Segmented, StatTile, StatTiles } from "@/components/section-kit";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { CAROUSEL_FLAGS, CAROUSEL_SLUG, buildSummary, formatCarouselNumber, hotReasonLabel, hotReasons, normalizeFlags } from "@/lib/carousels";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import {
  createCarouselAction,
  deleteCarouselAction,
  deleteCarouselStatusAction,
  moveCarouselStatusAction,
  saveCarouselStatusAction,
  sendCarouselToFeedAction,
  updateCarouselAction,
  type CarouselPatch
} from "@/lib/supabase/carousel-actions";
import type { CarouselsPageData } from "@/lib/supabase/carousel-data";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CarouselFlag, CarouselRow } from "@/lib/types";

type ViewMode = "board" | "table";
const VIEW_KEY = "carousels-view";

function applyPatch(carousel: CarouselRow, patch: CarouselPatch): CarouselRow {
  const next = { ...carousel, ...patch } as CarouselRow;
  if ("flags" in patch) next.flags = normalizeFlags(patch.flags);
  if (patch.status_id && patch.status_id !== carousel.status_id) next.status_changed_at = new Date().toISOString();
  return next;
}

export function CarouselsDashboard({ data, editable }: { data: CarouselsPageData; editable: boolean }) {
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
  const [statusFilter, setStatusFilter] = useState("");
  const [flagFilter, setFlagFilter] = useState<CarouselFlag | "any" | "">("");
  const [projectFilter, setProjectFilter] = useState("");
  const [showPublished, setShowPublished] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const [openId, setOpenId] = useState<string | null>(null);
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

  const store: CarouselStore = useMemo(
    () => ({
      editable,
      statuses,
      statusById,
      events,
      now,
      update,
      open: (carousel) => setOpenId(carousel.id),
      edit: (carousel) => {
        setOpenId(null);
        setEditId(carousel.id);
      },
      uploadImage
    }),
    [editable, statuses, statusById, events, now, update, uploadImage]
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

  const sendToFeed = async (carousel: CarouselRow) => {
    const res = await sendCarouselToFeedAction(carousel.id);
    notify({ title: res.ok ? res.message : "Не получилось", description: res.ok ? "Её видно в ленте рилс" : res.message });
    if (res.ok && res.data) {
      setCarousels((current) => current.map((item) => (item.id === carousel.id ? { ...item, feed_card_id: res.data!.feed_card_id } : item)));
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
  const active = useMemo(() => scoped.filter((carousel) => !carousel.is_archived), [scoped]);

  const projectOptions = useMemo(
    () => Array.from(new Set(scoped.map((carousel) => carousel.project?.trim()).filter((value): value is string => Boolean(value)))).sort((a, b) => a.localeCompare(b)),
    [scoped]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return scoped
      .filter((carousel) => (showArchived ? true : !carousel.is_archived))
      .filter((carousel) => (showPublished || statusFilter === publishedStatus?.id ? true : carousel.status_id !== publishedStatus?.id))
      .filter((carousel) => (statusFilter ? carousel.status_id === statusFilter : true))
      .filter((carousel) => (flagFilter === "any" ? carousel.flags.length > 0 : flagFilter ? carousel.flags.includes(flagFilter) : true))
      .filter((carousel) => (projectFilter ? (carousel.project || "").trim() === projectFilter : true))
      .filter((carousel) => {
        if (!query) return true;
        if (/^\d+$/.test(query)) return formatCarouselNumber(carousel.number).includes(query);
        return carousel.title.toLowerCase().includes(query) || (carousel.project || "").toLowerCase().includes(query);
      })
      .sort((a, b) => a.number - b.number);
  }, [scoped, search, statusFilter, flagFilter, projectFilter, showPublished, showArchived, publishedStatus?.id]);

  const boardStatuses = useMemo(() => {
    if (statusFilter) return statuses.filter((status) => status.id === statusFilter);
    return statuses.filter((status) => showPublished || status.id !== publishedStatus?.id);
  }, [statuses, statusFilter, showPublished, publishedStatus?.id]);

  // Statuses that have carousels come first, empty ones go to the end of the chip row.
  const counters = useMemo(() => {
    const list = statuses.map((status) => ({ status, count: active.filter((carousel) => carousel.status_id === status.id).length }));
    return [...list.filter((item) => item.count), ...list.filter((item) => !item.count)];
  }, [statuses, active]);

  const hot = useMemo(
    () =>
      active
        .map((carousel) => ({ carousel, reasons: hotReasons(carousel, statusById.get(carousel.status_id), now) }))
        .filter((item) => item.reasons.length)
        .sort((a, b) => Number(b.reasons.includes("urgent")) - Number(a.reasons.includes("urgent")) || a.carousel.number - b.carousel.number),
    [active, statusById, now]
  );

  const filtersActive = Boolean(search || statusFilter || flagFilter || projectFilter || showPublished || showArchived);
  const resetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setFlagFilter("");
    setProjectFilter("");
    setShowPublished(false);
    setShowArchived(false);
  };

  const copySummary = async () => {
    const text = buildSummary(active, statuses);
    if (!text) {
      notify({ title: "Нечего копировать", description: "Пока нет каруселей в работе." });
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
  const openCarousel = carousels.find((carousel) => carousel.id === openId) ?? null;
  const editCarousel = carousels.find((carousel) => carousel.id === editId) ?? null;
  const closeViewer = useCallback(() => setOpenId(null), []);
  const closeEditor = useCallback(() => setEditId(null), []);

  const inWork = active.filter((carousel) => carousel.status_id !== publishedStatus?.id).length;
  const readyStatus = statuses.find((status) => status.slug === CAROUSEL_SLUG.ready);
  const readyCount = readyStatus ? active.filter((carousel) => carousel.status_id === readyStatus.id).length : 0;
  const extraFilters = Number(Boolean(flagFilter)) + Number(Boolean(projectFilter)) + Number(showPublished) + Number(showArchived);

  /* ---------- Render ---------- */

  if (data.setupNeeded) {
    return (
      <main className="page-shell pb-16">
        <PageHead title="Карусели" />
        <EmptyNote
          title="Раздел ещё не подключён к базе"
          text="В Supabase нужно один раз выполнить файл supabase/add-carousels.sql (SQL Editor → вставить → Run). После этого здесь появятся карусели."
        />
      </main>
    );
  }

  return (
    <CarouselStoreContext.Provider value={store}>
      <main className="page-shell pb-16">
        <PageHead
          title="Карусели"
          summary={data.isPreview ? "Просмотр без базы: изменения не сохраняются" : undefined}
          actions={
            <>
              <Segmented
                className="hidden md:inline-flex"
                value={view}
                onChange={setView}
                options={[
                  { value: "board", label: <><LayoutGrid className="h-4 w-4" />Доска</> },
                  { value: "table", label: <><Table2 className="h-4 w-4" />Таблица</> }
                ]}
              />
              <Button variant="secondary" onClick={copySummary} title="Скопировать короткую сводку для Telegram">
                <ClipboardCopy className="h-4 w-4" />
                Сводка
              </Button>
              {editable ? (
                <>
                  <Button variant="secondary" size="icon" onClick={() => setStatusesOpen(true)} title="Статусы: названия, цвета, порядок" aria-label="Статусы">
                    <Settings2 className="h-4 w-4" />
                  </Button>
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Карусель
                  </Button>
                </>
              ) : null}
            </>
          }
        />

        <StatTiles>
          <StatTile tone="green" label="В работе" value={inWork} />
          {readyStatus ? (
            <StatTile
              tone="peach"
              label="Готовы к публикации"
              value={readyCount}
              active={statusFilter === readyStatus.id}
              onClick={() => setStatusFilter(statusFilter === readyStatus.id ? "" : readyStatus.id)}
            />
          ) : null}
          <StatTile tone="rose" label="Требуют внимания" value={hot.length} onClick={hot.length ? () => hotRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }) : undefined} />
        </StatTiles>

        {hot.length ? (
          <section ref={hotRef} className="mb-7 scroll-mt-24">
            <div className="mb-2.5 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent-lime,#d4f25a)]">
                <Flame className="h-3.5 w-3.5 text-[var(--ink)]" />
              </span>
              <span className="text-[14px] font-bold text-[var(--ink)]">Требуют внимания</span>
              <span className="text-[13px] font-semibold text-[var(--ink-faint)]">{hot.length}</span>
              <span className="hidden truncate text-[13px] text-[var(--ink-faint)] md:inline">— срочные, застрявшие дольше 7 дней и готовые к публикации на этой неделе</span>
            </div>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
              {hot.map(({ carousel, reasons }) => {
                const status = statusById.get(carousel.status_id);
                const urgent = reasons.includes("urgent");
                return (
                  <button
                    key={carousel.id}
                    type="button"
                    onClick={() => setOpenId(carousel.id)}
                    className="flex w-[264px] shrink-0 items-center gap-3 rounded-[22px] bg-white p-2 text-left shadow-[0_1px_2px_rgba(16,24,40,.04),0_6px_20px_rgba(16,24,40,.05)] transition hover:-translate-y-px"
                    style={{ outline: urgent ? `2px solid ${URGENT_COLOR}` : undefined, outlineOffset: -2 }}
                  >
                    <CarouselCover src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] w-11 shrink-0 rounded-[12px]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-bold text-[var(--ink)]">
                        <span className="tabular-nums">{formatCarouselNumber(carousel.number)}</span> {carousel.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-[var(--ink-soft)]">
                        {status ? <StatusDot color={status.color} size={6} /> : null}
                        {status?.title}
                      </div>
                      <div className="mt-0.5 truncate text-[12px] font-semibold" style={{ color: urgent ? URGENT_COLOR : ATTENTION_COLOR }}>
                        {reasons.map((reason) => hotReasonLabel(reason, carousel, now)).join(" · ")}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        <div className="mb-6 space-y-3">
          <div className="flex items-center gap-2">
            <SearchField className="min-w-0 flex-1 md:max-w-[360px]" value={search} onChange={setSearch} placeholder="Номер или название" />
            <button type="button" className="chip h-11 shrink-0" data-active={moreOpen} aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)}>
              <ListFilter className="h-4 w-4" />
              <span className="hidden sm:inline">Фильтры</span>
              {extraFilters ? <span className="chip-count">{extraFilters}</span> : null}
            </button>
            {filtersActive ? (
              <button type="button" onClick={resetFilters} className="hidden h-11 shrink-0 px-2 text-[14px] font-semibold text-[var(--ink-soft)] underline-offset-4 hover:text-[var(--ink)] hover:underline sm:block">
                Сбросить
              </button>
            ) : null}
          </div>

          <ChipRow>
            <Chip active={!statusFilter} onClick={() => setStatusFilter("")}>
              Все
            </Chip>
            {counters.map(({ status, count }) => (
              <Chip key={status.id} active={statusFilter === status.id} onClick={() => setStatusFilter(statusFilter === status.id ? "" : status.id)} dot={status.color} count={count} muted={!count}>
                {status.title}
              </Chip>
            ))}
          </ChipRow>

          {moreOpen ? (
            <div className="space-y-4 rounded-[24px] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_24px_rgba(16,24,40,.05)] sm:p-5">
              <FilterGroup label="Отметки">
                <Chip active={!flagFilter} onClick={() => setFlagFilter("")}>
                  Все
                </Chip>
                <Chip active={flagFilter === "any"} onClick={() => setFlagFilter(flagFilter === "any" ? "" : "any")}>
                  С любой отметкой
                </Chip>
                {CAROUSEL_FLAGS.map((flag) => (
                  <Chip key={flag.value} active={flagFilter === flag.value} dot={flag.color} onClick={() => setFlagFilter(flagFilter === flag.value ? "" : (flag.value as CarouselFlag))}>
                    {flag.label}
                  </Chip>
                ))}
              </FilterGroup>
              {projectOptions.length ? (
                <FilterGroup label="Проект">
                  <Chip active={!projectFilter} onClick={() => setProjectFilter("")}>
                    Все
                  </Chip>
                  {projectOptions.map((project) => (
                    <Chip key={project} active={projectFilter === project} onClick={() => setProjectFilter(projectFilter === project ? "" : project)}>
                      {project}
                    </Chip>
                  ))}
                </FilterGroup>
              ) : null}
              <FilterGroup label="Показать ещё">
                <Chip active={showPublished} onClick={() => setShowPublished((value) => !value)}>
                  Опубликованные
                </Chip>
                <Chip active={showArchived} onClick={() => setShowArchived((value) => !value)}>
                  Архив
                </Chip>
              </FilterGroup>
            </div>
          ) : null}

          {filtersActive ? (
            <div className="flex items-center gap-3 text-[13px] text-[var(--ink-faint)]">
              Показано {filtered.length} из {scoped.length}
              <button type="button" onClick={resetFilters} className="font-semibold text-[var(--ink-soft)] underline underline-offset-4 sm:hidden">
                Сбросить
              </button>
            </div>
          ) : null}
        </div>

        {filtered.length ? (
          view === "board" ? (
            <CarouselBoard carousels={filtered} statuses={boardStatuses} />
          ) : (
            <>
              <div className="hidden md:block">
                <CarouselTable carousels={filtered} />
              </div>
              <div className="md:hidden">
                <CarouselBoard carousels={filtered} statuses={boardStatuses} desktop={false} />
              </div>
            </>
          )
        ) : (
          <EmptyNote
            title={scoped.length ? "Ничего не нашлось" : "Пока нет каруселей"}
            text={scoped.length ? "Попробуй другой фильтр или нажми «Сбросить»." : editable ? "Нажми «Карусель», чтобы добавить первую." : "Карусели добавляются в режиме правки."}
          />
        )}
      </main>

      <CarouselViewer carousel={openCarousel} onClose={closeViewer} onDelete={deleteCarousel} onSendToFeed={sendToFeed} />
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
    </CarouselStoreContext.Provider>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="eyebrow">{label}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
