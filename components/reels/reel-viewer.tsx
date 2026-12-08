"use client";

import { useState } from "react";
import { AlertTriangle, ArrowDownToLine, Copy, CopyPlus, Eye, EyeOff, FolderOpen, Link2, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PublishButton, ReelCover, StateDot } from "@/components/reels/reel-card";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { cleanRefUrl, downloadUrl, REEL_STATES, reelStateMeta, refNeedsCleaning, shortDate, stateDate, type ReelState } from "@/lib/reels";
import { cn } from "@/lib/utils";
import type { CardTypeRow, ContentCard } from "@/lib/types";

export type ReelActions = {
  togglePublished: (card: ContentCard) => void;
  setState: (card: ContentCard, state: ReelState) => void;
  edit: (card: ContentCard) => void;
  togglePinned: (card: ContentCard) => void;
  toggleHidden: (card: ContentCard) => void;
  duplicate: (card: ContentCard) => void;
  remove: (card: ContentCard) => void;
  copy: (text: string, label: string) => void;
};

export function StateSwitch({ value, onChange }: { value: ReelState; onChange: (state: ReelState) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-full bg-[#f1f2f3] p-1" role="radiogroup" aria-label="Статус">
      {REEL_STATES.map((state) => {
        const active = state.value === value;
        return (
          <button
            key={state.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(state.value)}
            className={cn("flex h-10 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-medium transition", active ? "bg-[var(--ink)] text-white" : "text-[var(--ink-soft)]")}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: state.color }} />
            <span className="truncate">{state.value === "ready" ? "Готов" : state.short}</span>
          </button>
        );
      })}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]">
      <span className="text-[var(--ink-faint)]">{label}</span>
      <span className="min-w-0 text-right font-semibold">{children}</span>
    </div>
  );
}

export function ReelViewer({
  card,
  state,
  type,
  editable,
  onClose,
  actions
}: {
  card: ContentCard | null;
  state: ReelState;
  type?: CardTypeRow;
  editable: boolean;
  onClose: () => void;
  actions: ReelActions;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!card) return null;

  const published = Boolean(card.published_at);
  const download = downloadUrl(card.link);
  const ref = card.ref_url || "";
  const refDirty = refNeedsCleaning(ref);
  const meta = reelStateMeta(state);

  return (
    <Sheet open onClose={onClose} title={card.title} className="sm:max-w-3xl">
      <div className="grid gap-5 p-5 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)] sm:gap-7">
        <ReelCover src={card.thumbnail_url} alt={card.title} size="full" className="mx-auto aspect-[4/5] w-[70%] rounded-[22px] sm:w-full" />

        <div className="min-w-0 space-y-5">
          <div className="space-y-2">
            {download ? (
              <a href={download} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--lime)] text-[15px] font-medium text-[var(--ink)] active:scale-[0.99]">
                <ArrowDownToLine className="h-5 w-5" /> Скачать видео
              </a>
            ) : null}
            {state !== "trash" ? (
              <div className="flex">
                <PublishButton size="lg" published={published} publishedAt={card.published_at} onToggle={() => actions.togglePublished(card)} />
              </div>
            ) : null}
          </div>

          {editable ? <StateSwitch value={state} onChange={(next) => actions.setState(card, next)} /> : null}

          <div className="divide-y divide-[var(--hair)] border-y border-[var(--hair)]">
            <Row label="Статус">
              <span className="inline-flex items-center gap-1.5">
                <StateDot state={state} />
                {meta.label}
                {stateDate(card) ? <span className="font-normal text-[var(--ink-faint)]">с {shortDate(stateDate(card))}</span> : null}
              </span>
            </Row>
            {published ? <Row label="Опубликован">{shortDate(card.published_at)}</Row> : null}
            {card.created_at ? <Row label="Добавлен">{shortDate(card.created_at)}</Row> : null}
            <Row label="Аккаунт">{ACCOUNT_LABEL[card.project_key || "main"]}</Row>
            {type ? <Row label="Формат">{type.title}</Row> : null}
            {card.project_name ? <Row label="Проект">{card.project_name}</Row> : null}
            {card.room_zone ? <Row label="Зона">{card.room_zone}</Row> : null}
          </div>

          <div className="grid gap-2">
            {card.link ? (
              <a href={card.link} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2.5 rounded-full border border-[var(--hair)] bg-white px-4 text-[14px] font-medium hover:border-[var(--hair-strong)]">
                <FolderOpen className="h-[18px] w-[18px] text-[var(--ink-soft)]" /> Открыть в Dropbox
              </a>
            ) : null}
            {ref ? (
              <div className={cn("rounded-xl border bg-white", refDirty ? "border-[#d9a441]" : "border-[var(--hair)]")}>
                <div className="flex items-center gap-2 px-3.5 py-2.5">
                  <Link2 className="h-[18px] w-[18px] shrink-0 text-[var(--ink-soft)]" />
                  <a href={ref} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                    REF · {ref.replace(/^https?:\/\/(www\.)?/, "")}
                  </a>
                  <button type="button" onClick={() => actions.copy(cleanRefUrl(ref), "Ссылка на REF скопирована")} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgba(29,30,32,.06)]" aria-label="Скопировать">
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
                {refDirty ? (
                  <div className="flex items-start gap-2 border-t border-[#f0dfb8] bg-[#fdf7ea] px-3.5 py-2 text-[12px] text-[#7a5a14]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    В ссылке остался хвост «?…» из Instagram. Кнопка копирования отдаёт уже чистую ссылку{editable ? ", а при сохранении карточки он уберётся сам" : ""}.
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {card.notes ? <p className="whitespace-pre-wrap rounded-xl bg-[rgba(29,30,32,.04)] px-3.5 py-3 text-[14px] leading-relaxed">{card.notes}</p> : null}

          {editable ? (
            <div className="flex flex-wrap gap-2 border-t border-[var(--hair)] pt-4">
              <Button size="sm" onClick={() => actions.edit(card)}>
                <Pencil className="h-4 w-4" /> Редактировать
              </Button>
              <Button size="sm" variant="secondary" onClick={() => actions.togglePinned(card)}>
                {card.is_pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                {card.is_pinned ? "Открепить" : "Закрепить"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => actions.toggleHidden(card)}>
                {card.is_hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {card.is_hidden ? "Показать" : "Скрыть"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => actions.duplicate(card)}>
                <CopyPlus className="h-4 w-4" /> Копия
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" /> Удалить навсегда
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Удалить «${card.title}» навсегда?`}
        description="Ролик пропадёт с сайта и из плана. Если нужно просто убрать его — перенеси в «Корзину»."
        confirmLabel="Удалить"
        onConfirm={() => {
          setConfirmDelete(false);
          actions.remove(card);
        }}
      />
    </Sheet>
  );
}
