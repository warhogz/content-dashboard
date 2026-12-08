"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { BloggerCard } from "@/components/blogger-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Chip, ChipRow, EmptyNote, PageHead, SearchField, StatTile, StatTiles } from "@/components/section-kit";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { deleteBloggerAction } from "@/lib/supabase/blogger-actions";
import { formatAudience, mediaStatusColorMap } from "@/lib/media";
import { BloggerRow } from "@/lib/types";

// The editor is only needed in edit mode, so it is loaded on demand.
const AdminBloggerEditor = dynamic(() => import("@/components/admin-blogger-editor").then((mod) => mod.AdminBloggerEditor), { ssr: false });

// One page for both modes: view (/bloggers) and edit (/admin/bloggers).
export function BloggersDashboard({ bloggers, editable = false }: { bloggers: BloggerRow[]; editable?: boolean }) {
  const router = useRouter();
  const { push: notify } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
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
      if (!query) return true;
      return `${blogger.display_name} ${blogger.username || ""}`.toLowerCase().includes(query);
    });
    if (!editable) return list;
    // In edit mode the most recently changed come first.
    return [...list].sort((a, b) => ((a.updated_at || a.created_at || "") < (b.updated_at || b.created_at || "") ? 1 : -1));
  }, [bloggers, search, statusFilter, editable]);

  const withMaterial = bloggers.filter((item) => item.material_type !== "none" && item.material_url).length;
  const reach = formatAudience(bloggers.reduce((sum, item) => sum + (item.followers || 0), 0));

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
    <main className="page-shell pb-16">
      <PageHead
        title="Блогеры"
        actions={
          editable ? (
            <Button onClick={() => openEditor(null)}>
              <Plus className="h-4 w-4" />
              Блогер
            </Button>
          ) : null
        }
      />

      <StatTiles>
        <StatTile tone="green" label="Всего блогеров" value={bloggers.length} />
        <StatTile tone="peach" label="Общий охват" value={reach || "0"} unit="подп." />
        <StatTile tone="rose" label="С материалом" value={withMaterial} />
      </StatTiles>

      <div className="mb-6 space-y-3">
        <SearchField className="md:max-w-[360px]" value={search} onChange={setSearch} placeholder="Имя или @username" />
        {statusOptions.length ? (
          <ChipRow>
            <Chip active={!statusFilter} onClick={() => setStatusFilter("")}>
              Все
            </Chip>
            {statusOptions.map((status) => (
              <Chip key={status.title} active={statusFilter === status.title} dot={status.color} count={status.count} onClick={() => setStatusFilter(statusFilter === status.title ? "" : status.title)}>
                {status.title}
              </Chip>
            ))}
          </ChipRow>
        ) : null}
      </div>

      {filtered.length ? (
        <section className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((blogger) => (
            <BloggerCard
              key={blogger.id}
              blogger={blogger}
              footer={
                editable ? (
                  <>
                    <Button variant="secondary" size="sm" className="flex-1" onClick={() => openEditor(blogger)}>
                      <Pencil className="h-4 w-4" />
                      Изменить
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(blogger)} aria-label="Удалить">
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
          title={bloggers.length ? "Никого не нашлось" : "Пока нет блогеров"}
          text={bloggers.length ? "Попробуй другой статус или запрос." : editable ? "Нажми «Блогер», чтобы добавить первого." : "Блогеры добавляются в режиме правки."}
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
