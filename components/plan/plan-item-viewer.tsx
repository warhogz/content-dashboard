"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CarouselStoreContext, type CarouselStore } from "@/components/carousels/carousel-context";
import { CarouselViewer } from "@/components/carousels/carousel-viewer";
import { CarouselEditor } from "@/components/carousels/carousel-editor";
import { ReelViewer, type ReelActions } from "@/components/reels/reel-viewer";
import { ReelEditor } from "@/components/reels/reel-editor";
import { useToast } from "@/components/ui/toast";
import { CAROUSEL_SLUG, customFlags, normalizeFlags, withShelf, type CarouselShelf } from "@/lib/carousels";
import { isReelType, reelState, reelStateChange } from "@/lib/reels";
import {
  deleteCardAction,
  duplicateCardAction,
  setReelPlaceAction,
  setReelPublishedAction,
  setReelRefAction,
  setReelStateAction,
  toggleCardHiddenAction,
  toggleCardPinnedAction
} from "@/lib/supabase/card-actions";
import { deleteCarouselAction, setCarouselMarksAction, updateCarouselAction, type CarouselPatch } from "@/lib/supabase/carousel-actions";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import { loadPlanViewerItem, type PlanViewerItem } from "@/lib/supabase/plan-viewer";
import { useMarkLoading } from "@/lib/page-loading";
import type { CarouselRow, ContentCard, PlanMetadataCatalogs } from "@/lib/types";

type Loaded = Extract<PlanViewerItem, { ok: true }>;
type CardItem = Extract<Loaded, { kind: "card" }>;
type CarouselItem = Extract<Loaded, { kind: "carousel" }>;

const noop = () => undefined;

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

/**
 * «Раскрыть» in the Plan: the same window as on the Reels / Carousels pages.
 * On the public plan it is the no-sign-in view («Опубликован», «Пробный режим», REF, Креативы / Отложенные).
 * In edit mode (catalogs given) it is the full one: «Редактировать», pin, hide, copy, delete — as on those pages.
 */
export function PlanItemViewer({ itemId, catalogs = null, onClose }: { itemId: string | null; catalogs?: PlanMetadataCatalogs | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [item, setItem] = useState<Loaded | null>(null);
  const [open, setOpen] = useState(false);
  const request = useRef(0);
  const live = useRef({ onClose, toast });
  live.current = { onClose, toast };

  useEffect(() => {
    if (!itemId) {
      setOpen(false);
      return;
    }
    const id = ++request.current;
    void loadPlanViewerItem(itemId).then((result) => {
      if (id !== request.current) return;
      if (!result.ok) {
        live.current.toast.push({ title: "Не получилось открыть", description: result.message });
        live.current.onClose();
        return;
      }
      setItem(result);
      setOpen(true);
    });
  }, [itemId]);

  const close = useCallback(() => {
    request.current += 1;
    setOpen(false);
    onClose();
  }, [onClose]);

  const saved = useCallback(
    (message: string) => {
      toast.push({ title: message });
      router.refresh();
    },
    [router, toast]
  );

  // After the editor saves: the window shows the new title, cover and links, and the plan behind it too.
  const reload = useCallback(() => {
    router.refresh();
    if (!itemId) return;
    const id = request.current;
    void loadPlanViewerItem(itemId).then((result) => {
      if (id === request.current && result.ok) setItem(result);
    });
  }, [itemId, router]);

  // Deleted for good: the window closes, the plan reloads without it.
  const removed = useCallback(
    (message: string) => {
      toast.push({ title: message });
      close();
      router.refresh();
    },
    [close, router, toast]
  );

  return (
    <>
      {itemId && !open ? <OnItsWay /> : null}
      {item?.kind === "card" ? (
        <CardViewer item={item} open={open} catalogs={catalogs} onClose={close} onChange={(card) => setItem({ ...item, card })} onSaved={saved} onReload={reload} onRemoved={removed} />
      ) : null}
      {item?.kind === "carousel" ? (
        <CarouselView item={item} open={open} editable={Boolean(catalogs)} onClose={close} onChange={(carousel) => setItem({ ...item, carousel })} onSaved={saved} onReload={reload} onRemoved={removed} />
      ) : null}
    </>
  );
}

/** The card was tapped and is loading: the line on top of the page runs. */
function OnItsWay() {
  useMarkLoading();
  return null;
}

function CardViewer({
  item,
  open,
  catalogs,
  onClose,
  onChange,
  onSaved,
  onReload,
  onRemoved
}: {
  item: CardItem;
  open: boolean;
  catalogs: PlanMetadataCatalogs | null;
  onClose: () => void;
  onChange: (card: ContentCard) => void;
  onSaved: (message: string) => void;
  onReload: () => void;
  onRemoved: (message: string) => void;
}) {
  const toast = useToast();
  const editable = Boolean(catalogs);
  const [editing, setEditing] = useState(false);
  const statusById = useMemo(() => new Map(item.statuses.map((status) => [status.id, status])), [item.statuses]);
  const type = item.types.find((row) => row.id === item.card.type_id) ?? item.card.type ?? undefined;
  const state = reelState(item.card, statusById);
  const latest = useRef(item.card);
  latest.current = item.card;

  // Shown at once, rolled back if the server says no (as on the Reels page).
  const run = useCallback(
    async (change: Partial<ContentCard>, save: () => Promise<{ ok: boolean; message: string }>) => {
      const before = latest.current;
      onChange({ ...before, ...change });
      if (item.preview) {
        toast.push({ title: "Локальный просмотр", description: "Изменение видно только у тебя и не сохраняется." });
        return false;
      }
      const result = await save();
      if (!result.ok) {
        onChange(before);
        toast.push({ title: "Не получилось", description: result.message });
        return false;
      }
      onSaved(result.message);
      return true;
    },
    [item.preview, onChange, onSaved, toast]
  );

  const actions: ReelActions = {
    togglePublished: (card) => {
      const next = !card.published_at;
      void run({ published_at: next ? new Date().toISOString() : null }, () => setReelPublishedAction(card.id, next));
    },
    setState: (card, next) => {
      if (next === state) return;
      if (editable) {
        void run(reelStateChange(card, next, item.statuses), () => setReelStateAction(card.id, next));
        return;
      }
      // Without sign-in, as on the Reels page: «Готов», «Пробный режим», «Креативы», «Отложенные», not the trash.
      if (next === "trash" || state === "trash") return;
      void run(reelStateChange(card, next, item.statuses), () => setReelPlaceAction(card.id, next));
    },
    setRef: (card, url) => run({ ref_url: url || null }, () => setReelRefAction(card.id, url)),
    copy: (text, label) => {
      navigator.clipboard?.writeText(text).then(
        () => toast.push({ title: label }),
        () => toast.push({ title: "Не получилось скопировать" })
      );
    },
    edit: editable ? () => setEditing(true) : noop,
    togglePinned: editable ? (card) => void run({ is_pinned: !card.is_pinned }, () => toggleCardPinnedAction(formData({ id: card.id, is_pinned: String(card.is_pinned) }))) : noop,
    toggleHidden: editable ? (card) => void run({ is_hidden: !card.is_hidden }, () => toggleCardHiddenAction(formData({ id: card.id, is_hidden: String(card.is_hidden) }))) : noop,
    duplicate: editable
      ? async (card) => {
          const result = await duplicateCardAction(formData({ id: card.id }));
          if (result.ok) onSaved("Копия создана");
          else toast.push({ title: "Не получилось", description: result.message });
        }
      : noop,
    remove: editable
      ? async (card) => {
          const result = await deleteCardAction(formData({ id: card.id }));
          if (result.ok) onRemoved("Удалено");
          else toast.push({ title: "Не получилось", description: result.message });
        }
      : noop
  };

  return (
    <>
      <ReelViewer
        open={open && !editing}
        card={item.card}
        state={state}
        type={type}
        editable={editable}
        kind={isReelType(type) ? "reel" : "post"}
        onClose={onClose}
        actions={actions}
      />
      {editable && editing && catalogs ? (
        <ReelEditor
          key={item.card.id}
          open
          card={item.card}
          account={item.card.project_key || "main"}
          statuses={item.statuses}
          types={item.types}
          catalogs={catalogs}
          defaultFormat={isReelType(type) ? "reel" : "post"}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onReload();
          }}
        />
      ) : null}
    </>
  );
}

function CarouselView({
  item,
  open,
  editable,
  onClose,
  onChange,
  onSaved,
  onReload,
  onRemoved
}: {
  item: CarouselItem;
  open: boolean;
  editable: boolean;
  onClose: () => void;
  onChange: (carousel: CarouselRow) => void;
  onSaved: (message: string) => void;
  onReload: () => void;
  onRemoved: (message: string) => void;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const latest = useRef(item.carousel);
  latest.current = item.carousel;

  const marks = useCallback(
    async (carousel: CarouselRow, change: { published?: boolean; trial?: boolean; shelf?: CarouselShelf | null }) => {
      const before = latest.current;
      const next: CarouselRow = { ...before };
      if (typeof change.published === "boolean") {
        const status = item.statuses.find((row) => row.slug === (change.published ? CAROUSEL_SLUG.published : CAROUSEL_SLUG.ready));
        if (status) next.status_id = status.id;
        next.published_at = change.published ? new Date().toISOString().slice(0, 10) : null;
      }
      if (typeof change.trial === "boolean") {
        const flags = before.flags.filter((flag) => flag !== "trial");
        next.flags = normalizeFlags(change.trial ? ["trial", ...flags] : flags);
      }
      if (change.shelf !== undefined) next.flags = withShelf(next.flags, change.shelf);
      onChange(next);
      if (item.preview) {
        toast.push({ title: "Локальный просмотр", description: "База не подключена, изменения не сохраняются." });
        return true;
      }
      const result = await setCarouselMarksAction(carousel.id, change);
      if (!result.ok) {
        onChange(before);
        toast.push({ title: "Не сохранилось", description: result.message });
        return false;
      }
      if (result.data) onChange({ ...result.data, flags: normalizeFlags(result.data.flags) });
      onSaved(result.message);
      return true;
    },
    [item.preview, item.statuses, onChange, onSaved, toast]
  );

  // Edit mode: the same saving as on the Carousels page (it needs sign-in on the server).
  const update = useCallback(
    async (id: string, patch: CarouselPatch) => {
      const before = latest.current;
      onChange({ ...before, ...patch, flags: "flags" in patch ? normalizeFlags(patch.flags) : before.flags } as CarouselRow);
      if (item.preview) {
        toast.push({ title: "Локальный просмотр", description: "База не подключена, изменения не сохраняются." });
        return true;
      }
      const result = await updateCarouselAction(id, patch);
      if (!result.ok) {
        onChange(before);
        toast.push({ title: "Не сохранилось", description: result.message });
        return false;
      }
      if (result.data) onChange({ ...result.data, flags: normalizeFlags(result.data.flags) });
      onSaved(result.message);
      return true;
    },
    [item.preview, onChange, onSaved, toast]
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
      statuses: item.statuses,
      statusById: new Map(item.statuses.map((status) => [status.id, status])),
      events: item.events,
      labels: customFlags([item.carousel]),
      now: new Date(),
      update: editable ? update : async () => false,
      marks,
      open: noop,
      edit: editable ? () => setEditing(true) : noop,
      uploadImage: editable ? uploadImage : async () => null
    }),
    [editable, item.statuses, item.events, item.carousel, update, marks, uploadImage]
  );

  const remove = async (carousel: CarouselRow) => {
    const result = await deleteCarouselAction(carousel.id);
    if (result.ok) onRemoved(result.message);
    else toast.push({ title: "Не удалилось", description: result.message });
  };

  return (
    <CarouselStoreContext.Provider value={store}>
      <CarouselViewer open={open && !editing} carousel={item.carousel} onClose={onClose} onDelete={editable ? remove : noop} />
      {editable && editing ? (
        <CarouselEditor
          carousel={item.carousel}
          onClose={() => {
            setEditing(false);
            onReload();
          }}
        />
      ) : null}
    </CarouselStoreContext.Provider>
  );
}
