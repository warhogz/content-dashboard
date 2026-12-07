"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCopy, Flame, LayoutGrid, Pencil, Plus, Settings2, SlidersHorizontal, Table2 } from "lucide-react";
import { CarouselStoreContext, type CarouselStore } from "@/components/carousels/carousel-context";
import { CarouselBoard } from "@/components/carousels/carousel-board";
import { CarouselCreateDialog, CarouselEditor, CarouselStatusManager } from "@/components/carousels/carousel-editor";
import { CarouselCover, StatusDot, pillStyle } from "@/components/carousels/carousel-parts";
import { CarouselTable } from "@/components/carousels/carousel-table";
import { CarouselViewer } from "@/components/carousels/carousel-viewer";
import { EmptyState } from "@/components/empty-state";
import { ProjectSegmentedToggle } from "@/components/project-segmented-toggle";
import { SearchBar } from "@/components/search-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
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
import { CarouselFlag, CarouselRow, ProjectKey } from "@/lib/types";

type ViewMode = "board" | "table";
const VIEW_KEY = "carousels-view";

const PUBLIC_NAV = [
  { href: "/", label: "Grid" },
  { href: "/bloggers", label: "Bloggers" },
  { href: "/press", label: "Press" },
  { href: "/carousels", label: "Carousels" },
  { href: "/plan", label: "Plan" }
];
const ADMIN_NAV = [
  { href: "/admin", label: "Content" },
  { href: "/admin/bloggers", label: "Bloggers" },
  { href: "/admin/press", label: "Press" },
  { href: "/admin/carousels", label: "Carousels" },
  { href: "/admin/plan", label: "Plan" }
];

function Nav({ editable }: { editable: boolean }) {
  const items = editable ? ADMIN_NAV : PUBLIC_NAV;
  const current = editable ? "/admin/carousels" : "/carousels";
  return (
    <div
      className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border p-1 backdrop-blur-xl"
      style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)", boxShadow: "var(--theme-shadow-lift)" }}
    >
      {items.map((item) =>
        item.href === current ? (
          <span key={item.href} className="rounded-full px-3 py-2 text-sm font-medium sm:px-4" style={pillStyle(true)}>
            {item.label}
          </span>
        ) : (
          <Link key={item.href} href={item.href} className="rounded-full px-3 py-2 text-sm font-medium transition sm:px-4" style={pillStyle(false)}>
            {item.label}
          </Link>
        )
      )}
    </div>
  );
}

function applyPatch(carousel: CarouselRow, patch: CarouselPatch): CarouselRow {
  const next = { ...carousel, ...patch } as CarouselRow;
  if ("flags" in patch) next.flags = normalizeFlags(patch.flags);
  if (patch.status_id && patch.status_id !== carousel.status_id) next.status_changed_at = new Date().toISOString();
  return next;
}

export function CarouselsDashboard({ data, editable }: { data: CarouselsPageData; editable: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [carousels, setCarousels] = useState(data.carousels);
  const [events, setEvents] = useState(data.events);
  const statuses = data.statuses;
  const [now] = useState(() => new Date());

  useEffect(() => setCarousels(data.carousels), [data.carousels]);
  useEffect(() => setEvents(data.events), [data.events]);

  const [projectScope, setProjectScope] = useState<ProjectKey>("main");
  const [view, setView] = useState<ViewMode>("board");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [flagFilter, setFlagFilter] = useState<CarouselFlag | "any" | "">("");
  const [projectFilter, setProjectFilter] = useState("");
  const [showPublished, setShowPublished] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [statusesOpen, setStatusesOpen] = useState(false);
  const previewWarned = useRef(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_KEY);
    if (saved === "board" || saved === "table") setView(saved);
  }, []);
  useEffect(() => window.localStorage.setItem(VIEW_KEY, view), [view]);

  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses]);
  const publishedStatus = statuses.find((status) => status.slug === CAROUSEL_SLUG.published);

  /* ---------- Changes ---------- */

  const update = useCallback(
    async (id: string, patch: CarouselPatch) => {
      const before = carousels.find((item) => item.id === id);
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
          toast.push({ title: "Локальный просмотр", description: "База не подключена, изменения не сохраняются." });
        }
        return true;
      }

      const res = await updateCarouselAction(id, patch);
      if (!res.ok) {
        setCarousels((current) => current.map((item) => (item.id === id ? before : item)));
        toast.push({ title: "Не сохранилось", description: res.message });
        return false;
      }
      if (res.data) setCarousels((current) => current.map((item) => (item.id === id ? { ...res.data!, flags: normalizeFlags(res.data!.flags) } : item)));
      if (statusChanged) toast.push({ title: res.message });
      router.refresh();
      return true;
    },
    [carousels, data.isPreview, router, statusById, toast]
  );

  const uploadImage = useCallback(
    async (file: File) => {
      if (!supabase) {
        toast.push({ title: "Загрузка недоступна", description: "База не подключена. Вставь ссылку на файл в Dropbox." });
        return null;
      }
      const optimized = await optimizeImageForUpload(file, { maxDimension: 2000, quality: 0.84 });
      const ext = optimized.file.type === "image/png" ? "png" : optimized.file.type === "image/webp" ? "webp" : "jpg";
      const path = `carousels/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("thumbnails").upload(path, optimized.file, { upsert: true, contentType: optimized.file.type });
      if (error) {
        toast.push({ title: "Ошибка загрузки", description: error.message });
        return null;
      }
      return supabase.storage.from("thumbnails").getPublicUrl(path).data.publicUrl;
    },
    [supabase, toast]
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
    const res = await createCarouselAction({ ...input, project_key: projectScope });
    toast.push({ title: res.ok ? res.message : "Не добавилось", description: res.ok ? `${formatCarouselNumber(input.number)} ${input.title}` : res.message });
    if (res.ok && res.data) {
      setCarousels((current) => [...current, { ...res.data!, flags: [] }]);
      router.refresh();
    }
    return res.ok;
  };

  const deleteCarousel = async (carousel: CarouselRow) => {
    const res = await deleteCarouselAction(carousel.id);
    toast.push({ title: res.ok ? res.message : "Не удалилось", description: res.ok ? undefined : res.message });
    if (res.ok) {
      setOpenId(null);
      setCarousels((current) => current.filter((item) => item.id !== carousel.id));
      router.refresh();
    }
  };

  const sendToFeed = async (carousel: CarouselRow) => {
    const res = await sendCarouselToFeedAction(carousel.id);
    toast.push({ title: res.ok ? res.message : "Не получилось", description: res.ok ? "Её видно в ленте Grid" : res.message });
    if (res.ok && res.data) {
      setCarousels((current) => current.map((item) => (item.id === carousel.id ? { ...item, feed_card_id: res.data!.feed_card_id } : item)));
      router.refresh();
    }
  };

  const statusResult = (res: { ok: boolean; message: string }) => {
    if (!res.ok) toast.push({ title: "Не сохранилось", description: res.message });
    else if (res.message) toast.push({ title: res.message });
    if (res.ok) router.refresh();
    return res.ok;
  };

  /* ---------- Filtering ---------- */

  const scoped = useMemo(() => carousels.filter((carousel) => carousel.project_key === projectScope), [carousels, projectScope]);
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

  const counters = useMemo(() => statuses.map((status) => ({ status, count: active.filter((carousel) => carousel.status_id === status.id).length })), [statuses, active]);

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
      toast.push({ title: "Нечего копировать", description: "Пока нет каруселей в работе." });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ title: "Сводка скопирована", description: "Вставь её в Telegram." });
    } catch {
      window.prompt("Скопируй сводку:", text);
    }
  };

  const nextNumber = useMemo(() => Math.max(0, ...scoped.map((carousel) => carousel.number)) + 1, [scoped]);
  const openCarousel = carousels.find((carousel) => carousel.id === openId) ?? null;
  const editCarousel = carousels.find((carousel) => carousel.id === editId) ?? null;

  /* ---------- Render ---------- */

  if (data.setupNeeded) {
    return (
      <main className="page-shell space-y-6 py-6 sm:py-8">
        <Nav editable={editable} />
        <EmptyState
          title="Раздел ещё не подключён к базе"
          description="В Supabase нужно один раз выполнить файл supabase/add-carousels.sql (SQL Editor → вставить → Run). После этого здесь появятся карусели."
        />
      </main>
    );
  }

  return (
    <CarouselStoreContext.Provider value={store}>
      <main className="page-shell space-y-6 py-6 sm:space-y-8 sm:py-8">
        <section
          className="overflow-hidden rounded-[32px] border p-5 backdrop-blur-2xl sm:p-6 lg:p-8"
          style={{ borderColor: "var(--theme-border)", background: "var(--theme-hero-bg)", boxShadow: "var(--theme-shadow)" }}
        >
          <div className="flex flex-col items-center gap-6 text-center">
            <div className="label">Карусели{projectScope === "mena" ? " · Mena" : ""}</div>

            <div className="-mx-5 w-[calc(100%+2.5rem)] overflow-x-auto px-5 pb-1 sm:mx-0 sm:w-full sm:px-0">
              <div className="flex gap-3 sm:grid sm:grid-cols-4 xl:grid-cols-8">
                {counters.map(({ status, count }) => {
                  const selected = statusFilter === status.id;
                  return (
                    <button
                      key={status.id}
                      type="button"
                      onClick={() => setStatusFilter(selected ? "" : status.id)}
                      className={`min-w-[132px] rounded-[26px] border px-4 py-4 text-left backdrop-blur-xl transition duration-200 hover:-translate-y-0.5 sm:order-none sm:min-w-0 ${count || selected ? "" : "order-last"}`}
                      style={{
                        borderColor: selected ? status.color : `${status.color}55`,
                        background: selected ? `color-mix(in srgb, ${status.color} 16%, var(--theme-surface-soft))` : "var(--theme-surface-soft)",
                        boxShadow: `0 0 0 1px ${status.color}${selected ? "55" : "18"} inset, 0 0 38px ${status.color}${selected ? "40" : "24"}`,
                        opacity: count || selected ? 1 : 0.6
                      }}
                    >
                      <div className="min-h-[2.4em] text-[11px] uppercase leading-tight tracking-[0.12em]" style={{ color: "var(--theme-text-muted)" }}>
                        {status.title}
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-3">
                        <div className="text-3xl font-semibold tabular-nums" style={{ color: "var(--theme-text)" }}>
                          {count}
                        </div>
                        <StatusDot color={status.color} size={14} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {hot.length ? (
          <section
            className="rounded-[28px] border p-4 backdrop-blur-2xl"
            style={{ borderColor: "#f9731666", background: "color-mix(in srgb, #f97316 7%, var(--theme-surface))", boxShadow: "0 0 40px #f9731622" }}
          >
            <div className="mb-3 flex items-center gap-2">
              <Flame className="h-4 w-4" style={{ color: "#f97316" }} />
              <div className="text-sm font-semibold" style={{ color: "var(--theme-text)" }}>
                Горит
              </div>
              <span className="text-xs" style={{ color: "var(--theme-text-muted)" }}>
                срочные, застрявшие дольше 7 дней и готовые к публикации на этой неделе
              </span>
            </div>
            <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
              {hot.map(({ carousel, reasons }) => {
                const status = statusById.get(carousel.status_id);
                return (
                  <button
                    key={carousel.id}
                    type="button"
                    onClick={() => setOpenId(carousel.id)}
                    className="flex min-w-[250px] max-w-[300px] items-center gap-3 rounded-[20px] border p-2 text-left transition hover:-translate-y-0.5"
                    style={{ borderColor: reasons.includes("urgent") ? "#ef444488" : "var(--theme-border)", background: "var(--theme-surface)" }}
                  >
                    <CarouselCover key={carousel.cover_url || "none"} src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] w-12 shrink-0" rounded="rounded-xl" small />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium" style={{ color: "var(--theme-text)" }}>
                        <span className="tabular-nums">{formatCarouselNumber(carousel.number)}</span> {carousel.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs" style={{ color: "var(--theme-text-muted)" }}>
                        {status ? <StatusDot color={status.color} size={6} /> : null}
                        {status?.title}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-medium" style={{ color: reasons.includes("urgent") ? "#ef4444" : "#f97316" }}>
                        {reasons.map((reason) => hotReasonLabel(reason, carousel, now)).join(" · ")}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        <div
          className="space-y-4 rounded-[30px] border p-4 backdrop-blur-2xl"
          style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface)", boxShadow: "var(--theme-shadow)" }}
        >
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="label hidden sm:block">Навигация</div>
              <ProjectSegmentedToggle
                value={projectScope}
                onChange={setProjectScope}
                options={[
                  { value: "main", label: "LA" },
                  { value: "mena", label: "Mena" }
                ]}
              />
              <Nav editable={editable} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center gap-1 rounded-full border p-1"
                style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)", boxShadow: "var(--theme-shadow-lift)" }}
              >
                {[
                  { value: "board" as const, label: "Доска", icon: LayoutGrid },
                  { value: "table" as const, label: "Таблица", icon: Table2 }
                ].map((item) => (
                  <button key={item.value} type="button" onClick={() => setView(item.value)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition" style={pillStyle(view === item.value)}>
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                ))}
              </div>
              <Button variant="outline" onClick={copySummary} title="Скопировать короткую сводку для Telegram">
                <ClipboardCopy className="h-4 w-4" />
                Сводка
              </Button>
              {editable ? (
                <>
                  <Button variant="outline" onClick={() => setStatusesOpen(true)} title="Переименовать, добавить или переставить статусы">
                    <Settings2 className="h-4 w-4" />
                    Статусы
                  </Button>
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Карусель
                  </Button>
                </>
              ) : (
                <Link
                  href="/admin/carousels"
                  className="inline-flex h-10 items-center gap-2 rounded-2xl border px-4 text-sm font-medium transition hover:bg-[var(--theme-surface-strong)]"
                  style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface)", color: "var(--theme-text)" }}
                >
                  <Pencil className="h-4 w-4" />
                  Править
                </Link>
              )}
            </div>
          </div>

          <div className="flex gap-2 md:hidden">
            <div className="min-w-0 flex-1">
              <SearchBar value={search} onChange={setSearch} placeholder="Номер или название" />
            </div>
            <Button variant="outline" className="h-11" onClick={() => setFiltersOpen((value) => !value)} aria-expanded={filtersOpen}>
              <SlidersHorizontal className="h-4 w-4" />
              {filtersActive ? "Фильтры •" : "Фильтры"}
            </Button>
          </div>

          <div className={`${filtersOpen ? "grid" : "hidden"} gap-3 md:grid md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,0.8fr))_auto]`}>
            <div className="hidden md:block">
              <SearchBar value={search} onChange={setSearch} placeholder="Номер или название" />
            </div>
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">Все статусы</option>
              {statuses.map((status) => (
                <option key={status.id} value={status.id}>
                  {status.title}
                </option>
              ))}
            </Select>
            <Select value={flagFilter} onChange={(event) => setFlagFilter(event.target.value as CarouselFlag | "any" | "")}>
              <option value="">Все отметки</option>
              <option value="any">С любой отметкой</option>
              {CAROUSEL_FLAGS.map((flag) => (
                <option key={flag.value} value={flag.value}>
                  {flag.label}
                </option>
              ))}
            </Select>
            <Select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
              <option value="">Все проекты</option>
              {projectOptions.map((project) => (
                <option key={project} value={project}>
                  {project}
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={resetFilters} disabled={!filtersActive}>
              Сбросить
            </Button>
          </div>

          <div className="flex flex-wrap gap-4 px-1 text-sm" style={{ color: "var(--theme-text)" }}>
            <label className={`${filtersOpen ? "inline-flex" : "hidden"} cursor-pointer items-center gap-2 md:inline-flex`}>
              <Checkbox checked={showPublished} onChange={(event) => setShowPublished(event.target.checked)} />
              Показать опубликованные
            </label>
            <label className={`${filtersOpen ? "inline-flex" : "hidden"} cursor-pointer items-center gap-2 md:inline-flex`}>
              <Checkbox checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
              Показать архив
            </label>
            <span style={{ color: "var(--theme-text-muted)" }}>
              Показано {filtered.length} из {scoped.length}
            </span>
          </div>
        </div>

        {data.isPreview ? (
          <div className="rounded-2xl border px-4 py-3 text-sm" style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)", color: "var(--theme-text-muted)" }}>
            Локальный просмотр без базы: показаны стартовые карусели, изменения не сохраняются.
          </div>
        ) : null}

        {filtered.length ? (
          view === "board" ? (
            <CarouselBoard carousels={filtered} statuses={boardStatuses} />
          ) : (
            <CarouselTable carousels={filtered} />
          )
        ) : (
          <EmptyState
            title={scoped.length ? "Ничего не нашлось" : "Пока нет каруселей"}
            description={scoped.length ? "Попробуй другой фильтр или нажми «Сбросить»." : editable ? "Нажми «+ Карусель», чтобы добавить первую." : "Карусели добавляются в режиме правки."}
          />
        )}
      </main>

      <CarouselViewer carousel={openCarousel} onClose={() => setOpenId(null)} onDelete={deleteCarousel} onSendToFeed={sendToFeed} />
      {editable ? (
        <>
          <CarouselEditor carousel={editCarousel} onClose={() => setEditId(null)} />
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
