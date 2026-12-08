"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, ArrowUpRight, Eye, EyeOff, FileText, FolderOpen, Instagram, Pencil, PenTool, Send, Trash2 } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselQuickEdit } from "@/components/carousels/carousel-card";
import { ATTENTION_COLOR, CarouselCover, FlagChip, StatusDot } from "@/components/carousels/carousel-parts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { CAROUSEL_LINKS, CAROUSEL_SLUG, STUCK_AFTER_DAYS, daysInStatus, formatCarouselNumber, formatShortDate, slidesLabel } from "@/lib/carousels";
import { CarouselRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const LINK_ICON = {
  dropbox_url: FolderOpen,
  figma_url: PenTool,
  texts_url: FileText,
  instagram_url: Instagram
} as const;

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="min-w-0 rounded-[18px] bg-[rgba(18,17,19,.035)] px-3.5 py-3">
      <div className="text-[12px] text-[var(--ink-soft)]">{label}</div>
      <div className="mt-0.5 truncate text-[14px] font-medium">{value}</div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-[12px] font-medium text-[var(--ink-soft)]">{children}</div>;
}

export function CarouselViewer({
  open = true,
  carousel,
  onClose,
  onDelete,
  onSendToFeed
}: {
  open?: boolean;
  carousel: CarouselRow | null;
  onClose: () => void;
  onDelete: (carousel: CarouselRow) => void;
  onSendToFeed: (carousel: CarouselRow) => Promise<void>;
}) {
  const store = useCarouselStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sending, setSending] = useState(false);

  if (!carousel) return null;

  const status = store.statusById.get(carousel.status_id);
  const links = CAROUSEL_LINKS.filter((link) => carousel[link.key]);
  const history = store.events.filter((event) => event.carousel_id === carousel.id).slice(0, 12);
  const slides = slidesLabel(carousel);
  const days = daysInStatus(carousel, store.now);
  const publishedStatus = store.statuses.find((item) => item.slug === CAROUSEL_SLUG.published);
  const readyStatus = store.statuses.find((item) => item.slug === CAROUSEL_SLUG.ready);
  const isPublished = Boolean(publishedStatus && carousel.status_id === publishedStatus.id);

  // The switch moves the carousel to "Опубликовано" (the date is filled in by the server) and back to "Готово".
  const togglePublished = () => {
    if (!publishedStatus) return;
    const target = isPublished ? readyStatus?.id : publishedStatus.id;
    if (target) store.update(carousel.id, { status_id: target });
  };

  return (
    <Sheet open={open} onClose={confirmDelete ? () => undefined : onClose} bare className="sm:max-w-[980px]">
      <div className="grid gap-0 p-2 sm:grid-cols-[minmax(0,400px)_minmax(0,1fr)] sm:gap-7 sm:p-3.5">
        <div className="space-y-3">
          <CarouselCover src={carousel.cover_url} alt={carousel.title} className="aspect-[5/4] rounded-[24px] sm:aspect-[4/5] sm:rounded-[26px]" />
          {carousel.preview_url ? (
            <a href={carousel.preview_url} target="_blank" rel="noreferrer" className="group block rounded-[22px] bg-[rgba(18,17,19,.035)] p-2">
              <div className="flex items-center justify-between px-1.5 pb-2 pt-0.5 text-[12px] font-medium text-[var(--ink-soft)]">
                Все слайды
                <ArrowUpRight className="arrow-turn h-3.5 w-3.5" />
              </div>
              <CarouselCover src={carousel.preview_url} alt={`${carousel.title}: все слайды`} className="aspect-[16/9] rounded-[16px] bg-white" contain />
            </a>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col px-2 pb-[max(12px,env(safe-area-inset-bottom))] pt-4 sm:px-0 sm:pb-1.5 sm:pr-2.5 sm:pt-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--ink-soft)]">
            <StatusDot color={status?.color || "#a6a2a3"} size={7} />
            {status?.title || "Без статуса"}
            <span style={days > STUCK_AFTER_DAYS ? { color: ATTENTION_COLOR, fontWeight: 500 } : undefined}>· {days} дн. в этом статусе</span>
          </div>
          <h2 className="display mt-3 pr-12 text-[30px] sm:text-[40px]">
            <span className="num mr-3 tabular-nums">{formatCarouselNumber(carousel.number)}</span>
            {carousel.title}
            {carousel.project ? <span className="display-sub">{carousel.project}</span> : null}
          </h2>

          {store.editable && publishedStatus ? (
            <div
              role="presentation"
              onClick={togglePublished}
              className={cn(
                "mt-5 flex h-[68px] w-full cursor-pointer select-none items-center gap-3 rounded-[24px] pl-5 pr-3.5 text-left transition-all duration-300 sm:mt-7 sm:h-[72px]",
                isPublished ? "bg-[linear-gradient(135deg,rgba(110,38,57,.07),rgba(196,107,127,.12))] shadow-[inset_0_0_0_1px_rgba(110,38,57,.18)]" : "bg-white shadow-[inset_0_0_0_1px_var(--hair)]"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-medium">{isPublished ? "Опубликована" : "Не опубликована"}</span>
                <span className={cn("mt-0.5 block truncate text-[12px]", isPublished ? "text-[var(--wine)]" : "text-[var(--ink-soft)]")}>
                  {isPublished ? `${carousel.published_at ? `вышла ${formatShortDate(carousel.published_at)} · ` : ""}нажми, чтобы вернуть в «${readyStatus?.title || "Готово"}»` : "нажми, когда выложишь в Instagram"}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={isPublished}
                aria-label="Опубликована"
                onClick={(event) => {
                  event.stopPropagation();
                  togglePublished();
                }}
                className="switch switch-lg"
              />
            </div>
          ) : null}

          {store.editable ? (
            <div className="mt-4">
              <Label>Статус</Label>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Статус">
                {store.statuses.map((item) => {
                  const active = item.id === carousel.status_id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => !active && store.update(carousel.id, { status_id: item.id })}
                      className={cn(
                        "inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-all sm:h-9 duration-300 [transition-timing-function:var(--spring)] active:scale-95",
                        active ? "bg-[var(--ink)] text-white shadow-[0_6px_16px_-6px_rgba(18,17,19,.6)]" : "bg-[rgba(18,17,19,.045)] text-[var(--ink-soft)] hover:bg-[rgba(18,17,19,.08)] hover:text-[var(--ink)]"
                      )}
                    >
                      <StatusDot color={item.color} size={7} />
                      {item.title}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : carousel.flags.length ? (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {carousel.flags.map((flag) => (
                <FlagChip key={flag} flag={flag} />
              ))}
            </div>
          ) : null}

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Info label="Аккаунт" value={ACCOUNT_LABEL[carousel.project_key || "main"]} />
            <Info label="Слайды" value={slides || null} />
            <Info label="Дизайн" value={carousel.designer} />
            <Info label="Тексты" value={carousel.copywriter} />
            <Info label="Создана" value={formatShortDate(carousel.created_on)} />
            <Info label="Стала «Готово»" value={formatShortDate(carousel.ready_at)} />
            <Info label="План публикации" value={formatShortDate(carousel.publish_on)} />
            <Info label="Опубликована" value={formatShortDate(carousel.published_at)} />
          </div>

          {carousel.notes ? <p className="mt-3 whitespace-pre-wrap rounded-[18px] bg-[rgba(18,17,19,.035)] px-4 py-3 text-[14px] leading-relaxed">{carousel.notes}</p> : null}

          {links.length ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {links.map((link) => {
                const Icon = LINK_ICON[link.key];
                return (
                  <a
                    key={link.key}
                    href={carousel[link.key] || "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex h-12 min-w-0 items-center gap-2.5 rounded-full bg-white pl-4 pr-1.5 shadow-[inset_0_0_0_1px_var(--hair)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--hair-strong)]"
                  >
                    <Icon className="h-[17px] w-[17px] shrink-0 text-[var(--ink-soft)]" strokeWidth={1.7} />
                    <span className="min-w-0 flex-1 truncate text-[14px] font-[450]">{link.label}</span>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(18,17,19,.05)] transition group-hover:bg-[rgba(18,17,19,.09)]">
                      <ArrowUpRight className="arrow-turn h-4 w-4" />
                    </span>
                  </a>
                );
              })}
            </div>
          ) : !store.editable ? (
            <div className="mt-4 text-[14px] text-[var(--ink-faint)]">Ссылок пока нет</div>
          ) : null}

          {store.editable ? <CarouselQuickEdit carousel={carousel} className="mt-4 rounded-[22px] bg-[rgba(18,17,19,.035)] p-4" /> : null}

          {history.length ? (
            <div className="mt-5">
              <Label>История</Label>
              <ol className="relative space-y-2.5 pl-1">
                <span aria-hidden className="absolute bottom-2 left-[8px] top-2 w-px bg-[var(--hair-strong)]" />
                {history.map((event, index) => {
                  const eventStatus = event.status_id ? store.statusById.get(event.status_id) : undefined;
                  return (
                    <li key={event.id} className="relative flex items-center gap-3 text-[14px] [animation:fadeUp_.5s_var(--ease)_both]" style={{ animationDelay: `${index * 40}ms` }}>
                      <span className="relative z-[1] h-2.5 w-2.5 shrink-0 rounded-full ring-[3px] ring-white" style={{ background: eventStatus?.color || "#a6a2a3" }} />
                      <span className="w-14 shrink-0 tabular-nums text-[var(--ink-faint)]">{formatShortDate(event.changed_at)}</span>
                      <span className="truncate">{eventStatus?.title || event.status_title}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {store.editable ? (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--hair)] pt-4 [&>button]:h-10 sm:[&>button]:h-9">
              <Button size="sm" onClick={() => store.edit(carousel)}>
                <Pencil className="h-4 w-4" /> Изменить всё
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={sending || Boolean(carousel.feed_card_id)}
                title={carousel.feed_card_id ? "Карточка уже есть в ленте" : "Создать карточку в ленте с этой обложкой и ссылкой"}
                onClick={async () => {
                  setSending(true);
                  await onSendToFeed(carousel);
                  setSending(false);
                }}
              >
                <Send className="h-4 w-4" />
                {carousel.feed_card_id ? "Уже в ленте" : sending ? "Отправляю…" : "В ленту"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => store.update(carousel.id, { is_hidden: !carousel.is_hidden })} title={carousel.is_hidden ? "Снова показывать на общей странице" : "Не показывать на общей странице"}>
                {carousel.is_hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {carousel.is_hidden ? "Показать" : "Скрыть"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => store.update(carousel.id, { is_archived: !carousel.is_archived })}>
                {carousel.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                {carousel.is_archived ? "Из архива" : "В архив"}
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
        title={`Удалить ${formatCarouselNumber(carousel.number)} ${carousel.title}?`}
        description="Карусель и её история удалятся насовсем. Если нужно просто убрать с доски — нажми «В архив»."
        confirmLabel="Удалить"
        onConfirm={() => {
          setConfirmDelete(false);
          onDelete(carousel);
        }}
      />
    </Sheet>
  );
}
