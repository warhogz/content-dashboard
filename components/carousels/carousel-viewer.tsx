"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, ArrowUpRight, Eye, EyeOff, Pencil, Send, Trash2 } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselQuickEdit, CarouselStatusSelect } from "@/components/carousels/carousel-card";
import { CarouselCover, CarouselStatusBadge, FlagChip } from "@/components/carousels/carousel-parts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Sheet } from "@/components/section-kit";
import { Button } from "@/components/ui/button";
import { CAROUSEL_LINKS, daysInStatus, formatCarouselNumber, formatShortDate, slidesLabel } from "@/lib/carousels";
import { CarouselRow } from "@/lib/types";

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="border-t border-[var(--hair)] py-2.5">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 text-[14px] text-[var(--ink)]">{value}</div>
    </div>
  );
}

export function CarouselViewer({
  carousel,
  onClose,
  onDelete,
  onSendToFeed
}: {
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

  const footer = store.editable ? (
    <>
      <Button size="sm" variant="ghost" className="mr-auto text-[#e5484d] hover:text-[#e5484d]" onClick={() => setConfirmDelete(true)}>
        <Trash2 className="h-4 w-4" />
        Удалить
      </Button>
      <Button size="sm" variant="secondary" onClick={() => store.update(carousel.id, { is_hidden: !carousel.is_hidden })} title={carousel.is_hidden ? "Снова показывать на общей странице" : "Не показывать на общей странице"}>
        {carousel.is_hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        {carousel.is_hidden ? "Показать" : "Скрыть"}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => store.update(carousel.id, { is_archived: !carousel.is_archived })}>
        {carousel.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
        {carousel.is_archived ? "Из архива" : "В архив"}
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
      <Button size="sm" onClick={() => store.edit(carousel)}>
        <Pencil className="h-4 w-4" />
        Изменить всё
      </Button>
    </>
  ) : null;

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      closeOnEscape={!confirmDelete}
      label={carousel.title}
      title={
        <span className="flex min-w-0 items-baseline gap-3">
          <span className="tabular-nums">{formatCarouselNumber(carousel.number)}</span>
          <span className="truncate">{carousel.title}</span>
        </span>
      }
      subtitle={carousel.project || undefined}
      footer={footer}
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)] md:gap-8">
        <div className="space-y-4">
          <CarouselCover src={carousel.cover_url} alt={carousel.title} className="mx-auto aspect-[4/5] max-w-[520px] rounded-[24px]" />
          {carousel.preview_url ? (
            <div className="space-y-2">
              <div className="eyebrow">Все слайды</div>
              <a href={carousel.preview_url} target="_blank" rel="noreferrer" className="block">
                <CarouselCover src={carousel.preview_url} alt={`${carousel.title}: все слайды`} className="aspect-[16/10] rounded-[24px]" contain />
              </a>
            </div>
          ) : null}
        </div>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={status} />}
            <span className="text-[13px] text-[var(--ink-faint)]">{daysInStatus(carousel, store.now)} дн. в этом статусе</span>
          </div>

          {store.editable ? (
            <CarouselQuickEdit carousel={carousel} />
          ) : carousel.flags.length ? (
            <div className="flex flex-wrap gap-1.5">
              {carousel.flags.map((flag) => (
                <FlagChip key={flag} flag={flag} />
              ))}
            </div>
          ) : null}

          {links.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {links.map((link) => (
                <a
                  key={link.key}
                  href={carousel[link.key] || "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center justify-between gap-2 rounded-full border border-[var(--hair)] bg-white pl-4 pr-1.5 text-[14px] font-semibold text-[var(--ink)] transition hover:border-[var(--hair-strong)]"
                >
                  {link.label}
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[rgba(16,24,40,.05)]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </a>
              ))}
            </div>
          ) : !store.editable ? (
            <div className="text-[14px] text-[var(--ink-faint)]">Ссылок пока нет</div>
          ) : null}

          <div className="grid grid-cols-2 gap-x-6">
            <Fact label="Слайды" value={slides || null} />
            <Fact label="Дизайн" value={carousel.designer} />
            <Fact label="Тексты" value={carousel.copywriter} />
            <Fact label="Создана" value={formatShortDate(carousel.created_on)} />
            <Fact label="Стала «Готово»" value={formatShortDate(carousel.ready_at)} />
            <Fact label="План публикации" value={formatShortDate(carousel.publish_on)} />
            <Fact label="Опубликована" value={formatShortDate(carousel.published_at)} />
          </div>

          {carousel.notes ? (
            <div className="space-y-2">
              <div className="eyebrow">Заметки</div>
              <p className="whitespace-pre-wrap text-[14px] leading-6 text-[var(--ink)]">{carousel.notes}</p>
            </div>
          ) : null}

          {history.length ? (
            <div className="space-y-2">
              <div className="eyebrow">История</div>
              <ol className="space-y-1.5">
                {history.map((event) => {
                  const eventStatus = event.status_id ? store.statusById.get(event.status_id) : undefined;
                  return (
                    <li key={event.id} className="flex items-center gap-2.5 text-[14px] text-[var(--ink)]">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: eventStatus?.color || "#94a3b8" }} />
                      <span className="w-16 shrink-0 tabular-nums text-[var(--ink-faint)]">{formatShortDate(event.changed_at)}</span>
                      {eventStatus?.title || event.status_title}
                    </li>
                  );
                })}
              </ol>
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
