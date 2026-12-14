"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CarouselStoreContext, type CarouselStore } from "@/components/carousels/carousel-context";
import { CarouselViewer } from "@/components/carousels/carousel-viewer";
import { ReelViewer, type ReelActions } from "@/components/reels/reel-viewer";
import { useToast } from "@/components/ui/toast";
import { CAROUSEL_SLUG, normalizeFlags } from "@/lib/carousels";
import { isReelType, READY_STATUS_SLUG, reelState, TRIAL_STATUS_SLUG } from "@/lib/reels";
import { setReelPublishedAction, setReelRefAction, setReelTrialAction } from "@/lib/supabase/card-actions";
import { setCarouselMarksAction } from "@/lib/supabase/carousel-actions";
import { loadPlanViewerItem, type PlanViewerItem } from "@/lib/supabase/plan-viewer";
import { useMarkLoading } from "@/lib/page-loading";
import type { CarouselRow, ContentCard } from "@/lib/types";

type Loaded = Extract<PlanViewerItem, { ok: true }>;
type CardItem = Extract<Loaded, { kind: "card" }>;
type CarouselItem = Extract<Loaded, { kind: "carousel" }>;

const noop = () => undefined;

/**
 * «Раскрыть» in the Plan: the same window as on the Reels / Carousels pages.
 * Here it is the no-sign-in view: «Опубликован», «Пробный режим» and REF work; editing stays on those pages.
 */
export function PlanItemViewer({ itemId, onClose }: { itemId: string | null; onClose: () => void }) {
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

  return (
    <>
      {itemId && !open ? <OnItsWay /> : null}
      {item?.kind === "card" ? <CardViewer item={item} open={open} onClose={close} onChange={(card) => setItem({ ...item, card })} onSaved={saved} /> : null}
      {item?.kind === "carousel" ? <CarouselView item={item} open={open} onClose={close} onChange={(carousel) => setItem({ ...item, carousel })} onSaved={saved} /> : null}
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
  onClose,
  onChange,
  onSaved
}: {
  item: CardItem;
  open: boolean;
  onClose: () => void;
  onChange: (card: ContentCard) => void;
  onSaved: (message: string) => void;
}) {
  const toast = useToast();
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
      // Without sign-in only «Готов» ↔ «Пробный режим», as on the Reels page.
      if (next === "trash" || state === "trash" || next === state) return;
      const statusId = item.statuses.find((status) => status.slug === (next === "trial" ? TRIAL_STATUS_SLUG : READY_STATUS_SLUG))?.id ?? card.status_id;
      void run({ status_id: statusId }, () => setReelTrialAction(card.id, next === "trial"));
    },
    setRef: (card, url) => run({ ref_url: url || null }, () => setReelRefAction(card.id, url)),
    copy: (text, label) => {
      navigator.clipboard?.writeText(text).then(
        () => toast.push({ title: label }),
        () => toast.push({ title: "Не получилось скопировать" })
      );
    },
    edit: noop,
    togglePinned: noop,
    toggleHidden: noop,
    duplicate: noop,
    remove: noop
  };

  return (
    <ReelViewer
      open={open}
      card={item.card}
      state={state}
      type={type}
      editable={false}
      kind={isReelType(type) ? "reel" : "post"}
      onClose={onClose}
      actions={actions}
    />
  );
}

function CarouselView({
  item,
  open,
  onClose,
  onChange,
  onSaved
}: {
  item: CarouselItem;
  open: boolean;
  onClose: () => void;
  onChange: (carousel: CarouselRow) => void;
  onSaved: (message: string) => void;
}) {
  const toast = useToast();
  const latest = useRef(item.carousel);
  latest.current = item.carousel;

  const marks = useCallback(
    async (carousel: CarouselRow, change: { published?: boolean; trial?: boolean }) => {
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

  const store: CarouselStore = useMemo(
    () => ({
      editable: false,
      statuses: item.statuses,
      statusById: new Map(item.statuses.map((status) => [status.id, status])),
      events: item.events,
      labels: [],
      now: new Date(),
      update: async () => false,
      marks,
      open: noop,
      edit: noop,
      uploadImage: async () => null
    }),
    [item.statuses, item.events, marks]
  );

  return (
    <CarouselStoreContext.Provider value={store}>
      <CarouselViewer open={open} carousel={item.carousel} onClose={onClose} onDelete={noop} />
    </CarouselStoreContext.Provider>
  );
}
