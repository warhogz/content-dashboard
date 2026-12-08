"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Users } from "lucide-react";
import { useCountUp } from "@/components/use-count-up";
import { BloggerCard } from "@/components/blogger-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AddPill, Chip, ChipRow, EmptyNote, PageHead, SearchField, StatTile, StatTiles } from "@/components/section-kit";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/carousels";
import { useToast } from "@/components/ui/toast";
import { deleteBloggerAction } from "@/lib/supabase/blogger-actions";
import { formatAudience, mediaStatusColorMap } from "@/lib/media";
import { BloggerRow } from "@/lib/types";

// The editor is only needed in edit mode, so it is loaded on demand.
const AdminBloggerEditor = dynamic(() => import("@/components/admin-blogger-editor").then((mod) => mod.AdminBloggerEditor), { ssr: false });

function Reach({ total }: { total: number }) {
  const shown = useCountUp(total, { duration: 1100 });
  return <>{formatAudience(shown) || "0"}</>;
}

// One page for both modes: view (/bloggers) and edit (/admin/bloggers).
export function BloggersDashboard({ bloggers, editable = false }: { bloggers: BloggerRow[]; editable?: boolean }) {
  const router = useRouter();
  const { push: notify } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [materialOnly, setMaterialOnly] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<BloggerRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<BloggerRow | null>(null);

  const statusOptions = useMemo(() => {
    const counts = new Map<string, { count: number; color: string }>();
    for (const blogger of bloggers) {
      const status = blogger.status?.trim();
      if (!status) continue;
      const current = counts.get(status);
      counts.set(status, { count: (current?.count || 0) + 1, color: current?.color || mediaStatusColorMap[blogger.status_color] || mediaStatusColorMap.gray });
    }
    return Array.from(counts, ([title, value]) => ({ title, ...value })).sort((a, b) => a.title.localeCompare(b.title, "ru"));
  }, [bloggers]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = bloggers.filter((blogger) => {
      if (statusFilter && (blogger.status || "").trim() !== statusFilter) return false;
      if (materialOnly && !(blogger.material_type !== "none" && blogger.material_url)) return false;
      if (!query) return true;
      return `${blogger.display_name} ${blogger.username || ""}`.toLowerCase().includes(query);
    });
    if (!editable) return list;
    // In edit mode the most recently changed come first.
    return [...list].sort((a, b) => ((a.updated_at || a.created_at || "") < (b.updated_at || b.created_at || "") ? 1 : -1));
  }, [bloggers, search, statusFilter, materialOnly, editable]);

  const withMaterial = bloggers.filter((item) => item.material_type !== "none" && item.material_url).length;
  const reachTotal = bloggers.reduce((sum, item) => sum + (item.followers || 0), 0);
  const summary = bloggers.length
    ? [`${bloggers.length} ${plural(bloggers.length, "блогер", "блогера", "блогеров")}`, reachTotal ? `охват ${formatAudience(reachTotal)}` : null].filter(Boolean).join(" · ")
    : "пока никого";

  const openEditor = useCallback((blogger: BloggerRow | null) => {
    setEditing(blogger);
    setEditorOpen(true);
  }, []);

  const deleteBlogger = async (id: string) => {
    const formData = new FormData();
    formData.set("id", id);
    const res = await deleteBloggerAction(formData);
    notify({ title: res.ok ? "Удалено" : "Не удалилось", description: res.message });
    router.refresh();
  };

  return (
    <main className="page-shell pb-24">
      <PageHead
        title="Блогеры"
        sub={summary}
        eyebrow={editable ? "Реклама · правка" : "Реклама"}
        actions={editable ? <AddPill label="Блогер" onClick={() => openEditor(null)} /> : null}
      />

      <StatTiles>
        <StatTile index={0} tone="wine" label="Всего блогеров" value={bloggers.length} />
        <StatTile index={1} tone="peach" label="Общий охват" value={<Reach total={reachTotal} />} unit="подписчиков" />
        <StatTile
          index={2}
          tone="green"
          label="С материалом"
          value={withMaterial}
          unit="сценарий или видео"
          shortUnit={" "}
          active={materialOnly}
          onClick={withMaterial ? () => setMaterialOnly((current) => !current) : undefined}
        />
      </StatTiles>

      <div className="rv mb-4 flex flex-col gap-2.5 sm:mb-6 sm:gap-3 lg:flex-row lg:items-center" style={{ "--i": 8 } as React.CSSProperties}>
        {statusOptions.length ? (
          <ChipRow className="min-w-0 flex-1">
            <Chip active={!statusFilter} onClick={() => setStatusFilter("")} count={bloggers.length}>
              Все
            </Chip>
            {statusOptions.map((status) => (
              <Chip key={status.title} active={statusFilter === status.title} dot={status.color} count={status.count} onClick={() => setStatusFilter(statusFilter === status.title ? "" : status.title)}>
                {status.title}
              </Chip>
            ))}
          </ChipRow>
        ) : (
          <div className="hidden flex-1 lg:block" />
        )}
        <SearchField className="w-full lg:w-[300px]" value={search} onChange={setSearch} placeholder="Имя или @username" />
      </div>

      {filtered.length ? (
        <section className="grid gap-3 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((blogger, index) => (
            <BloggerCard
              key={blogger.id}
              blogger={blogger}
              index={index}
              footer={
                editable ? (
                  <>
                    <Button variant="secondary" size="sm" className="h-10 flex-1" onClick={() => openEditor(blogger)}>
                      <Pencil className="h-4 w-4" />
                      Изменить
                    </Button>
                    <Button variant="ghost" size="sm" className="h-10 w-10 px-0" onClick={() => setConfirmDelete(blogger)} aria-label="Удалить">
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
          icon={<Users className="h-6 w-6" strokeWidth={1.6} />}
          title={bloggers.length ? "Никого не нашлось" : "Пока нет блогеров"}
          text={
            bloggers.length
              ? "Попробуй другой статус, фильтр или запрос."
              : editable
                ? "Добавь первого: имя, @username, охват и цену. Карточка соберётся сама."
                : "Здесь появятся блогеры для рекламы: охват, цена и статус переговоров."
          }
          action={
            bloggers.length ? (
              <button
                type="button"
                className="chip"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("");
                  setMaterialOnly(false);
                }}
              >
                Сбросить фильтры
              </button>
            ) : editable ? (
              <AddPill label="Добавить блогера" onClick={() => openEditor(null)} />
            ) : null
          }
        />
      )}

      {editable ? (
        <>
          <AdminBloggerEditor open={editorOpen} onOpenChange={setEditorOpen} blogger={editing} onSaved={() => router.refresh()} />
          <ConfirmDialog
            open={Boolean(confirmDelete)}
            onOpenChange={(open) => !open && setConfirmDelete(null)}
            title={`Удалить ${confirmDelete?.display_name || "блогера"}?`}
            description="Карточка удалится насовсем."
            confirmLabel="Удалить"
            onConfirm={() => {
              if (!confirmDelete) return;
              deleteBlogger(confirmDelete.id);
              setConfirmDelete(null);
            }}
          />
        </>
      ) : null}
    </main>
  );
}
