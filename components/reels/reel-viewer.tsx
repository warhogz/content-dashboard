"use client";

import { useState } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowUpRight, Check, Clock, Copy, Plus, X, Send, CopyPlus, Eye, EyeOff, FlaskConical, FolderOpen, Lightbulb, Link2, Pencil, Pin, PinOff, RotateCcw, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { CardShots } from "@/components/card-shots";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PublishSwitch, ReelCover, StateDot } from "@/components/reels/reel-card";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { cleanRefUrl, downloadUrl, formatLabel, REEL_STATES, reelStateMeta, refNeedsCleaning, shortDate, stateDate, WORK_STATES, type ReelState } from "@/lib/reels";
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
  /** Saves the REF link (empty = remove). Resolves to true when saved. */
  setRef: (card: ContentCard, url: string) => Promise<boolean>;
};

export function StateSwitch({ value, onChange, states = WORK_STATES }: { value: ReelState; onChange: (state: ReelState) => void; states?: typeof REEL_STATES }) {
  const found = states.findIndex((state) => state.value === value);
  const index = Math.max(0, found);
  const count = states.length;
  return (
    <div className="relative grid rounded-full bg-[rgba(18,17,19,.05)] p-1" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }} role="radiogroup" aria-label="Статус">
      {/* No pill when the reel is in none of these (in «Креативы» or «Отложенные»). */}
      <span
        className="absolute bottom-1 top-1 rounded-full bg-white shadow-[0_1px_2px_rgba(18,17,19,.08),0_4px_12px_-4px_rgba(18,17,19,.15)] transition-[left,opacity] duration-500 [transition-timing-function:var(--spring)]"
        style={{ left: `calc(4px + ${index} * (100% - 8px) / ${count})`, width: `calc((100% - 8px) / ${count})`, opacity: found < 0 ? 0 : 1 }}
      />
      {states.map((state) => {
        const active = state.value === value;
        return (
          <button
            key={state.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(state.value)}
            className={cn("relative flex h-10 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-medium transition-colors", active ? "text-[var(--ink)]" : "text-[var(--ink-soft)]")}
          >
            <span className="h-[7px] w-[7px] rounded-full" style={{ background: state.color }} />
            <span className="truncate">{state.value === "ready" ? "Готов" : state.short}</span>
          </button>
        );
      })}
    </div>
  );
}

function ShelfButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-12 min-w-0 items-center gap-2.5 rounded-[18px] bg-white px-4 text-left text-[13px] font-medium shadow-[inset_0_0_0_1px_var(--hair)] transition hover:shadow-[inset_0_0_0_1px_var(--hair-strong)] active:scale-[.98]"
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

/** «Креативы» and «Отложенные»: anyone can put a reel there and take it back, without signing in. */
function ShelfButtons({ card, state, actions }: { card: ContentCard; state: ReelState; actions: ReelActions }) {
  if (state === "trash") return null;
  const creative = <ShelfButton key="creative" icon={<Lightbulb className="h-4 w-4 shrink-0" style={{ color: reelStateMeta("creative").color }} />} label="В креативы" onClick={() => actions.setState(card, "creative")} />;
  const postpone = <ShelfButton key="postponed" icon={<Clock className="h-4 w-4 shrink-0" style={{ color: reelStateMeta("postponed").color }} />} label="Отложить" onClick={() => actions.setState(card, "postponed")} />;
  const back = <ShelfButton key="back" icon={<RotateCcw className="h-4 w-4 shrink-0 text-[var(--state-ready)]" />} label="Вернуть в работу" onClick={() => actions.setState(card, "ready")} />;
  return <div className="mt-2 grid grid-cols-2 gap-2">{state === "creative" ? [back, postpone] : state === "postponed" ? [back, creative] : [creative, postpone]}</div>;
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[18px] bg-[rgba(18,17,19,.035)] px-3.5 py-3">
      <div className="text-[12px] text-[var(--ink-soft)]">{label}</div>
      <div className="mt-0.5 truncate text-[14px] font-medium">{value}</div>
    </div>
  );
}

function LinkRow({ href, icon, label, action, onAction, download }: { href: string; icon: React.ReactNode; label: string; action: React.ReactNode; onAction?: () => void; download?: boolean }) {
  return (
    <div className="flex h-12 min-w-0 items-center gap-2.5 rounded-full bg-white pl-4 pr-1.5 shadow-[inset_0_0_0_1px_var(--hair)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hair-strong)]">
      <span className="shrink-0 text-[var(--ink-soft)]">{icon}</span>
      <a href={href} target={download ? undefined : "_blank"} rel="noreferrer" className="min-w-0 flex-1 truncate text-[14px] font-[450]">
        {label}
      </a>
      {onAction ? (
        <button type="button" onClick={onAction} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(18,17,19,.05)] transition hover:bg-[rgba(18,17,19,.09)] active:scale-90" aria-label="Скопировать">
          {action}
        </button>
      ) : (
        <a href={href} target={download ? undefined : "_blank"} rel="noreferrer" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(18,17,19,.05)] transition hover:bg-[rgba(18,17,19,.09)]" aria-hidden tabIndex={-1}>
          {action}
        </a>
      )}
    </div>
  );
}

/** REF link of the opened reel: add it, copy it or change it right here, without the editor. */
function RefRow({ card, editable, actions }: { card: ContentCard; editable: boolean; actions: ReelActions }) {
  const ref = card.ref_url || "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(ref);
  const [saving, setSaving] = useState(false);
  const refDirty = refNeedsCleaning(ref);

  const save = async () => {
    setSaving(true);
    const ok = await actions.setRef(card, cleanRefUrl(draft));
    setSaving(false);
    if (ok) setEditing(false);
  };

  if (editing) {
    return (
      <form
        className="flex h-12 min-w-0 items-center gap-1.5 rounded-full bg-white pl-4 pr-1.5 shadow-[inset_0_0_0_1px_var(--hair-strong)] sm:col-span-2"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Link2 className="h-[17px] w-[17px] shrink-0 text-[var(--ink-soft)]" />
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onPaste={(event) => {
            event.preventDefault();
            setDraft(cleanRefUrl(event.clipboardData.getData("text")));
          }}
          placeholder="https://www.instagram.com/reel/…"
          inputMode="url"
          className="min-w-0 flex-1 bg-transparent text-[14px] outline-none"
        />
        <button type="button" onClick={() => setEditing(false)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(18,17,19,.05)] transition hover:bg-[rgba(18,17,19,.09)] active:scale-90" aria-label="Отмена">
          <X className="h-4 w-4" />
        </button>
        <button type="submit" disabled={saving} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-white transition active:scale-90 disabled:opacity-50" aria-label="Сохранить">
          <Check className="h-4 w-4" />
        </button>
      </form>
    );
  }

  if (!ref) {
    return (
      <button
        type="button"
        onClick={() => {
          setDraft("");
          setEditing(true);
        }}
        className="flex h-12 min-w-0 items-center gap-2.5 rounded-full pl-4 pr-1.5 text-left text-[14px] font-[450] text-[var(--ink-soft)] shadow-[inset_0_0_0_1px_var(--hair)] transition hover:bg-white hover:text-[var(--ink)] sm:col-span-2"
      >
        <Link2 className="h-[17px] w-[17px] shrink-0" />
        <span className="min-w-0 flex-1 truncate">Добавить ссылку на REF</span>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(18,17,19,.05)]">
          <Plus className="h-4 w-4" />
        </span>
      </button>
    );
  }

  return (
    <div className="sm:col-span-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <div className="min-w-0 flex-1">
          <LinkRow
            href={cleanRefUrl(ref)}
            icon={<Link2 className="h-[17px] w-[17px]" />}
            label={`REF · ${cleanRefUrl(ref).replace(/^https?:\/\/(www\.)?/, "")}`}
            action={<Copy className="h-4 w-4" />}
            onAction={() => actions.copy(cleanRefUrl(ref), "Ссылка на REF скопирована")}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setDraft(cleanRefUrl(ref));
            setEditing(true);
          }}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-[var(--ink-soft)] shadow-[inset_0_0_0_1px_var(--hair)] transition hover:text-[var(--ink)] active:scale-95"
          aria-label="Изменить ссылку на REF"
          title="Изменить ссылку"
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>
      {refDirty ? (
        <div className="mt-1.5 flex items-start gap-2 px-3 text-[12px] text-[#8a5a14]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          В сохранённой ссылке был хвост «?…» из Instagram. Здесь и при копировании он уже убран{editable ? ", а при сохранении карточки уберётся навсегда" : ""}.
        </div>
      ) : null}
    </div>
  );
}

export function ReelViewer({
  open = true,
  card,
  state,
  type,
  editable,
  kind = "reel",
  onClose,
  actions
}: {
  open?: boolean;
  card: ContentCard | null;
  state: ReelState;
  type?: CardTypeRow;
  editable: boolean;
  /** "post": a post or carousel from the Carousels section. */
  kind?: "reel" | "post";
  onClose: () => void;
  actions: ReelActions;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!card) return null;

  const published = Boolean(card.published_at);
  const download = downloadUrl(card.link);
  const meta = reelStateMeta(state);
  const since = shortDate(stateDate(card));
  const trial = state === "trial";
  const tone = trial
    ? "bg-[linear-gradient(135deg,rgba(222,138,69,.08),rgba(241,174,116,.16))] shadow-[inset_0_0_0_1px_rgba(201,105,42,.22)]"
    : "bg-[linear-gradient(135deg,rgba(47,125,79,.07),rgba(109,191,139,.16))] shadow-[inset_0_0_0_1px_rgba(47,125,79,.22)]";

  // Statistics appear after the reel is out: then the block stands above the links, before that — under them.
  const shots = <CardShots key={`shots-${card.id}`} kind="card" id={card.id} className="min-w-0 sm:col-span-2" />;

  return (
    <Sheet open={open} onClose={onClose} bare className="sm:max-w-[960px]">
      <div className="grid gap-0 p-2 sm:grid-cols-[minmax(0,400px)_minmax(0,1fr)] sm:gap-7 sm:p-3.5">
        <ReelCover src={card.thumbnail_url} alt={card.title} size="full" className="aspect-[5/4] w-full rounded-[24px] sm:aspect-[4/5] sm:rounded-[26px]" />

        <div className="flex min-w-0 flex-col px-2 pb-3 pt-4 sm:px-0 sm:pb-1.5 sm:pr-2.5 sm:pt-3">
          <div className="flex items-center gap-2 text-[13px] text-[var(--ink-soft)]">
            <StateDot state={state} />
            {meta.label}
            {since ? ` · с ${since}` : ""}
          </div>
          <h2 className="display mt-3 pr-12 text-[30px] sm:text-[40px]">
            {card.title}
            {card.project_name ? <span className="display-sub">{card.project_name}</span> : null}
          </h2>

          {state !== "trash" ? (
            <div
              role="presentation"
              onClick={() => actions.togglePublished(card)}
              className={cn(
                "mt-5 flex h-[68px] cursor-pointer select-none w-full items-center gap-3 rounded-[24px] pl-5 pr-3.5 text-left transition-all duration-300 sm:mt-7 sm:h-[72px]",
                published ? tone : "bg-white shadow-[inset_0_0_0_1px_var(--hair)]"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-medium">
                  {trial ? (published ? "Выложен пробно" : "Ещё не выложен пробно") : published ? "Опубликован" : "Не опубликован"}
                </span>
                <span className={cn("mt-0.5 block truncate text-[12px]", published ? (trial ? "text-[#b8632a]" : "text-[var(--pub)]") : "text-[var(--ink-soft)]")}>
                  {published
                    ? `отмечено ${shortDate(card.published_at)} · нажми, чтобы снять`
                    : trial
                      ? "нажми, когда выложишь как пробный ролик"
                      : "нажми, когда выложишь в Instagram"}
                </span>
              </span>
              <PublishSwitch published={published} trial={trial} onToggle={() => actions.togglePublished(card)} size="lg" />
            </div>
          ) : null}

          {/* «Пробный режим» right from the opened reel, also without signing in. */}
          {state === "ready" && !published ? (
            <button
              type="button"
              onClick={() => actions.setState(card, "trial")}
              className="mt-2 flex h-12 w-full items-center gap-2.5 rounded-[18px] bg-[linear-gradient(135deg,rgba(222,138,69,.07),rgba(241,174,116,.15))] px-4 text-left text-[13px] shadow-[inset_0_0_0_1px_rgba(201,105,42,.2)] transition hover:shadow-[inset_0_0_0_1px_rgba(201,105,42,.36)] active:scale-[.99]"
            >
              <FlaskConical className="h-4 w-4 shrink-0 text-[#b8632a]" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">В пробный режим</span>
                <span className="text-[var(--ink-soft)]"> · сначала выложим пробно</span>
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" />
            </button>
          ) : null}

          {trial && !published && !editable ? (
            <button
              type="button"
              onClick={() => actions.setState(card, "ready")}
              className="mt-1 inline-flex h-10 items-center gap-2 self-start rounded-full px-2 text-[13px] text-[var(--ink-soft)] transition hover:text-[var(--ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Убрать из пробного режима
            </button>
          ) : null}

          {trial && published ? (
            <button
              type="button"
              onClick={() => actions.setState(card, "ready")}
              className="mt-2 flex h-12 w-full items-center gap-2.5 rounded-[18px] bg-white px-4 text-left text-[13px] shadow-[inset_0_0_0_1px_var(--hair)] transition hover:shadow-[inset_0_0_0_1px_var(--hair-strong)] active:scale-[.99]"
            >
              <Send className="h-4 w-4 shrink-0 text-[var(--wine)]" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">Показали всем подписчикам</span>
                <span className="text-[var(--ink-soft)]"> · станет «Опубликован»</span>
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" />
            </button>
          ) : null}

          {/* Posts from the old feed have no place for these; reels do. */}
          {kind === "post" ? null : <ShelfButtons card={card} state={state} actions={actions} />}

          {editable ? (
            <div className="mt-3">
              <StateSwitch value={state} onChange={(next) => actions.setState(card, next)} states={WORK_STATES} />
            </div>
          ) : null}

          <div className="mt-3 grid grid-cols-3 gap-2">
            <Info label="Аккаунт" value={ACCOUNT_LABEL[card.project_key || "main"]} />
            <Info label="Добавлен" value={card.created_at ? shortDate(card.created_at) : "—"} />
            <Info label={card.room_zone ? "Зона" : "Формат"} value={card.room_zone || formatLabel(type) || "—"} />
          </div>

          {/* Working notes are for those who edit, not for everyone who opens the site. */}
          {editable && card.notes ? <p className="mt-3 whitespace-pre-wrap rounded-[18px] bg-[rgba(18,17,19,.035)] px-4 py-3 text-[14px] leading-relaxed">{card.notes}</p> : null}

          <div className="mt-4 grid gap-2 pt-1 sm:mt-auto sm:grid-cols-2 sm:pt-5">
            {published ? shots : null}
            {download ? <LinkRow href={download} download icon={<ArrowDownToLine className="h-[17px] w-[17px]" />} label="Скачать видео" action={<ArrowDownToLine className="h-4 w-4" />} /> : null}
            {card.link ? <LinkRow href={card.link} icon={<FolderOpen className="h-[17px] w-[17px]" />} label="Папка в Dropbox" action={<ArrowUpRight className="h-4 w-4" />} /> : null}
            <RefRow key={`${card.id}|${card.ref_url || ""}`} card={card} editable={editable} actions={actions} />
            {published ? null : shots}
          </div>

          {editable ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--hair)] pt-4">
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
                <Trash2 className="h-4 w-4" /> Удалить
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
