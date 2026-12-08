"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { MediaOutletCard } from "@/components/media-outlet-card";
import { Chip, ChipRow, EmptyNote, PageHead, SearchField, SelectField, StatTile, StatTiles } from "@/components/section-kit";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { plural } from "@/lib/carousels";
import { audienceTotals, getOfferDeadline, isOfferActive, mediaStatusColorMap } from "@/lib/media";
import { deleteMediaOutletAction } from "@/lib/supabase/media-actions";
import { MediaOutletRow } from "@/lib/types";

// The editor is only needed in edit mode, so it is loaded on demand.
const AdminMediaEditor = dynamic(() => import("@/components/admin-media-editor").then((mod) => mod.AdminMediaEditor), { ssr: false });

type MediaSort = "recent" | "audience" | "deadline";

function useMediaFilters(outlets: MediaOutletRow[]) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState<MediaSort>("recent");

  const statusOptions = useMemo(() => {
    const counts = new Map<string, { count: number; color: string }>();
    for (const outlet of outlets) {
      const status = outlet.status?.trim();
      if (!status) continue;
      const current = counts.get(status);
      counts.set(status, { count: (current?.count || 0) + 1, color: current?.color || mediaStatusColorMap[outlet.status_color] || mediaStatusColorMap.gray });
    }
    return Array.from(counts, ([title, value]) => ({ title, ...value })).sort((a, b) => a.title.localeCompare(b.title, "ru"));
  }, [outlets]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = outlets.filter((outlet) => {
      if (statusFilter && (outlet.status || "").trim() !== statusFilter) return false;
      if (!query) return true;
      const haystack = [outlet.name, outlet.region, outlet.languages, outlet.instagram_url, outlet.website_url, outlet.formats].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(query);
    });

    if (sort === "audience") return [...result].sort((a, b) => (b.audience || 0) - (a.audience || 0));

    if (sort === "deadline") {
      const days = (outlet: MediaOutletRow) => {
        const deadline = getOfferDeadline(outlet.offer_until);
        if (!deadline) return Number.MAX_SAFE_INTEGER - 1;
        return deadline.daysLeft < 0 ? Number.MAX_SAFE_INTEGER : deadline.daysLeft;
      };
      return [...result].sort((a, b) => days(a) - days(b));
    }

    return [...result].sort((a, b) => ((a.updated_at || a.created_at || "") < (b.updated_at || b.created_at || "") ? 1 : -1));
  }, [outlets, search, statusFilter, sort]);

  return { search, setSearch, statusFilter, setStatusFilter, sort, setSort, statusOptions, filtered };
}

function mediaStats(outlets: MediaOutletRow[]) {
  const reach = audienceTotals(outlets)[0];
  return {
    total: outlets.length,
    reachValue: reach?.value || "0",
    reachUnit: reach?.unit || "",
    active: outlets.filter((item) => item.offer_until && isOfferActive(item)).length
  };
}

// One page for both modes: view (/press) and edit (/admin/press).
export function MediaDashboard({ outlets, editable = false }: { outlets: MediaOutletRow[]; editable?: boolean }) {
  const router = useRouter();
  const { push: notify } = useToast();
  const filters = useMediaFilters(outlets);
  const stats = useMemo(() => mediaStats(outlets), [outlets]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<MediaOutletRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MediaOutletRow | null>(null);

  const openEditor = (outlet: MediaOutletRow | null) => {
    setEditing(outlet);
    setEditorOpen(true);
  };

  const deleteOutlet = async (id: string) => {
    const formData = new FormData();
    formData.set("id", id);
    const res = await deleteMediaOutletAction(formData);
    notify({ title: res.ok ? "Удалено" : "Не удалилось", description: res.message });
    router.refresh();
  };

  return (
    <main className="page-shell pb-16">
      <PageHead
        title="Пресса"
        actions={
          editable ? (
            <Button onClick={() => openEditor(null)}>
              <Plus className="h-4 w-4" />
              Издание
            </Button>
          ) : null
        }
      />

      <StatTiles>
        <StatTile tone="green" label={plural(stats.total, "Издание", "Издания", "Изданий")} value={stats.total} />
        <StatTile tone="peach" label="Охват" value={stats.reachValue} unit={stats.reachUnit} />
        <StatTile tone="rose" label="Действующие предложения" value={stats.active} />
      </StatTiles>

      <div className="mb-6 space-y-3">
        <div className="flex gap-2">
          <SearchField className="min-w-0 flex-1 md:max-w-[360px] md:flex-none md:basis-[360px]" value={filters.search} onChange={filters.setSearch} placeholder="Поиск" />
          <SelectField className="w-[164px] shrink-0 sm:w-[190px]" value={filters.sort} onChange={(event) => filters.setSort(event.target.value as MediaSort)} aria-label="Порядок">
            <option value="recent">Сначала новые</option>
            <option value="audience">По аудитории</option>
            <option value="deadline">По сроку</option>
          </SelectField>
        </div>
        {filters.statusOptions.length ? (
          <ChipRow>
            <Chip active={!filters.statusFilter} onClick={() => filters.setStatusFilter("")}>
              Все
            </Chip>
            {filters.statusOptions.map((status) => (
              <Chip
                key={status.title}
                active={filters.statusFilter === status.title}
                dot={status.color}
                count={status.count}
                onClick={() => filters.setStatusFilter(filters.statusFilter === status.title ? "" : status.title)}
              >
                {status.title}
              </Chip>
            ))}
          </ChipRow>
        ) : null}
      </div>

      {filters.filtered.length ? (
        <section className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {filters.filtered.map((outlet) => (
            <MediaOutletCard
              key={outlet.id}
              outlet={outlet}
              footer={
                editable ? (
                  <>
                    <Button variant="secondary" size="sm" className="flex-1" onClick={() => openEditor(outlet)}>
                      <Pencil className="h-4 w-4" />
                      Изменить
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(outlet)} aria-label="Удалить">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                ) : undefined
              }
            />
          ))}
        </section>
      ) : (
        <EmptyNote
          title={outlets.length ? "Ничего не нашлось" : "Пока нет изданий"}
          text={
            outlets.length
              ? "Попробуй другой статус или запрос."
              : editable
                ? "Нажми «Издание» и просто вставь текст предложения — поля заполнятся сами."
                : "Издания добавляются в режиме правки."
          }
        />
      )}

      {editable ? (
        <>
          <AdminMediaEditor open={editorOpen} onOpenChange={setEditorOpen} outlet={editing} onSaved={() => router.refresh()} />
          <ConfirmDialog
            open={Boolean(confirmDelete)}
            onOpenChange={(open) => !open && setConfirmDelete(null)}
            title={`Удалить ${confirmDelete?.name || "издание"}?`}
            description="Карточка удалится насовсем."
            confirmLabel="Удалить"
            onConfirm={() => {
              if (!confirmDelete) return;
              deleteOutlet(confirmDelete.id);
              setConfirmDelete(null);
            }}
          />
        </>
      ) : null}
    </main>
  );
}
