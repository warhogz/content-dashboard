"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useAccount } from "@/components/account-context";
import { ReelCover } from "@/components/reels/reel-card";
import { ReelEditor } from "@/components/reels/reel-editor";
import { ReelViewer, type ReelActions } from "@/components/reels/reel-viewer";
import { useToast } from "@/components/ui/toast";
import { formatLabel, isReelType, READY_STATUS_SLUG, reelState, shortDate, TRIAL_STATUS_SLUG, type ReelState } from "@/lib/reels";
import {
  deleteCardAction,
  duplicateCardAction,
  setReelPublishedAction,
  setReelRefAction,
  setReelStateAction,
  setReelTrialAction,
  toggleCardHiddenAction,
  toggleCardPinnedAction
} from "@/lib/supabase/card-actions";
import type { CardTypeRow, ContentCard, PlanMetadataCatalogs, StatusRow } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Cards of the format «Карусель или пост» (old feed posts and carousels, and new ones), shown under the carousels. */
export type FeedPostsData = {
  cards: ContentCard[];
  statuses: StatusRow[];
  types: CardTypeRow[];
  catalogs?: PlanMetadataCatalogs;
  preview: boolean;
};

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function ts(value: string | null | undefined) {
  const time = value ? new Date(value).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

const PostTile = memo(function PostTile({ card, type, index, trial, onOpen }: { card: ContentCard; type?: CardTypeRow; index: number; trial: boolean; onOpen: (card: ContentCard) => void }) {
  const published = Boolean(card.published_at);
  return (
    <button
      type="button"
      onClick={() => onOpen(card)}
      className="rv group relative aspect-[4/5] overflow-hidden rounded-[20px] bg-[var(--paper-deep)] text-left shadow-[var(--shadow-1)] transition-[transform,box-shadow] duration-500 [transition-timing-function:var(--spring)] hover:-translate-y-1 hover:shadow-[var(--shadow-2)] active:scale-[.98] sm:rounded-[24px]"
      style={{ "--i": Math.min(index, 10) + 2 } as React.CSSProperties}
    >
      <ReelCover src={card.thumbnail_url} alt={card.title} className="absolute inset-0" imgClassName="transition-transform duration-700 group-hover:scale-[1.05]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.18),transparent_28%,transparent_60%,rgba(0,0,0,.22))]" />
      <span className="frost absolute left-2 top-2 inline-flex h-6 items-center rounded-full px-2 text-[11px] font-medium">{formatLabel(type) || "Пост"}</span>
      <div className="frost absolute inset-x-1.5 bottom-1.5 rounded-[14px] px-2.5 py-2 sm:inset-x-2 sm:bottom-2 sm:rounded-[16px]">
        <div className="line-clamp-2 text-[13px] font-medium leading-tight sm:text-[14px]">{card.title}</div>
        <div className={cn("mt-0.5 flex items-center gap-1.5 text-[11px] sm:text-[12px]", trial ? "text-[#b8632a]" : published ? "text-[var(--pub)]" : "text-[var(--ink-soft)]")}>
          <span className={cn("h-[6px] w-[6px] shrink-0 rounded-full", trial ? "bg-[#e58c4c]" : published ? "bg-[var(--pub-2)]" : "bg-[rgba(18,17,19,.22)]")} />
          {trial ? (published ? `пробно ${shortDate(card.published_at)}` : "пробный режим") : published ? `выложен ${shortDate(card.published_at)}` : "не выложен"}
        </div>
      </div>
    </button>
  );
});

export function FeedPostsSection({ data, editable }: { data: FeedPostsData; editable: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { account } = useAccount();
  const [items, setItems] = useState(data.cards);
  useEffect(() => setItems(data.cards), [data.cards]);

  const [showTrash, setShowTrash] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lastOpenId, setLastOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ card: ContentCard | null } | null>(null);

  const statusById = useMemo(() => new Map(data.statuses.map((status) => [status.id, status])), [data.statuses]);
  const typeById = useMemo(() => new Map(data.types.map((type) => [type.id, type])), [data.types]);
  const stateOf = useCallback((card: ContentCard) => reelState(card, statusById), [statusById]);

  const posts = useMemo(
    () =>
      items
        .filter((card) => (card.project_key || "main") === account && (editable || !card.is_hidden) && !isReelType(typeById.get(card.type_id) ?? card.type))
        .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || ts(b.created_at) - ts(a.created_at)),
    [items, account, editable, typeById]
  );
  const live = useMemo(() => posts.filter((card) => stateOf(card) !== "trash"), [posts, stateOf]);
  const trash = useMemo(() => posts.filter((card) => stateOf(card) === "trash"), [posts, stateOf]);
  const visible = showTrash ? trash : live;

  /* Changes are shown at once and rolled back if the server says no (same as in Reels). */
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
      if (data.preview) {
        toast.push({ title: "Локальный просмотр", description: "Изменение видно только у тебя и не сохраняется." });
        return false;
      }
      patch(card.id, card);
      toast.push({ title: "Не получилось", description: result.message });
      return false;
    },
    [patch, data.preview, toast]
  );

  const actions: ReelActions = useMemo(
    () => ({
      togglePublished: (card) => {
        const next = !card.published_at;
        run(card, { published_at: next ? new Date().toISOString() : null }, () => setReelPublishedAction(card.id, next), next ? "Отмечено: выложен" : "Отметка снята");
      },
      setState: (card, state: ReelState) => {
        const current = stateOf(card);
        if (current === state) return;
        // Without sign-in a post can only move between «Готов» and «Пробный режим», as reels do.
        const trashMove = state === "trash" || current === "trash";
        if (trashMove && !editable) return;
        const nowIso = new Date().toISOString();
        const change: Partial<ContentCard> =
          state === "trash"
            ? { is_archived: true, archived_at: nowIso, archived_from_status_id: card.status_id }
            : {
                is_archived: false,
                archived_at: null,
                archived_from_status_id: null,
                status_id: data.statuses.find((status) => status.slug === (state === "trial" ? TRIAL_STATUS_SLUG : READY_STATUS_SLUG))?.id ?? card.status_id
              };
        const save = () => (editable ? setReelStateAction(card.id, state) : setReelTrialAction(card.id, state === "trial"));
        run(
          card,
          change,
          save,
          state === "trash" ? "Перенесено в корзину" : current === "trash" ? "Возвращено из корзины" : state === "trial" ? "Теперь в «Пробном режиме»" : "Теперь «Готов к публикации»"
        );
      },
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
    [run, editable, stateOf, data.statuses, router, toast]
  );

  const openCard = useCallback((card: ContentCard) => {
    setOpenId(card.id);
    setLastOpenId(card.id);
  }, []);
  const viewerId = openId ?? lastOpenId;
  const viewed = viewerId ? items.find((card) => card.id === viewerId) ?? null : null;

  // Nothing to show and nothing to add: the block is left out.
  if (!posts.length && !editable) return null;

  return (
    <section className="mt-12 sm:mt-16">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <h2 className="text-[24px] font-medium tracking-[-0.035em] sm:text-[28px]">
            Карусели <span className="font-normal text-[var(--ink-faint)]">{live.length}</span>
          </h2>
          <p className="mt-1 text-[13px] text-[var(--ink-soft)] sm:text-[14px]">Посты и карусели ленты — карточки формата «Карусель или пост». Пронумерованные выше — это System Carousels.</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          {editable && trash.length ? (
            <button type="button" className="chip" data-active={showTrash} onClick={() => setShowTrash((value) => !value)}>
              Корзина <span className="chip-count">{trash.length}</span>
            </button>
          ) : null}
          {editable ? (
            <button type="button" onClick={() => setEditing({ card: null })} className="chip">
              <Plus className="h-4 w-4" /> Добавить пост
            </button>
          ) : null}
        </div>
      </div>

      {visible.length ? (
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((card, index) => (
            <PostTile key={card.id} card={card} type={typeById.get(card.type_id) ?? card.type} index={index} trial={stateOf(card) === "trial"} onOpen={openCard} />
          ))}
        </div>
      ) : (
        <p className="mt-5 rounded-[22px] bg-white/60 px-5 py-6 text-[14px] text-[var(--ink-soft)] shadow-[inset_0_0_0_1px_var(--hair)]">
          {showTrash ? "В корзине пусто." : "Пока нет постов. Нажми «Добавить пост» или поменяй формат ролика на «Карусель или пост»."}
        </p>
      )}

      <ReelViewer
        open={Boolean(openId)}
        card={viewed}
        state={viewed ? stateOf(viewed) : "ready"}
        type={viewed ? typeById.get(viewed.type_id) : undefined}
        editable={editable}
        kind="post"
        onClose={() => setOpenId(null)}
        actions={actions}
      />

      {editable && editing ? (
        <ReelEditor
          key={editing.card?.id || "new-post"}
          open
          card={editing.card}
          account={account}
          statuses={data.statuses}
          types={data.types}
          catalogs={data.catalogs ?? { projects: [], rooms: [], categories: [] }}
          defaultFormat="post"
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
    </section>
  );
}
