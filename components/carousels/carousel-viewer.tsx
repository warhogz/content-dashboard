"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Archive, ArchiveRestore, Eye, EyeOff, Pencil, Send, Trash2, X, ExternalLink } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselQuickEdit, CarouselStatusSelect } from "@/components/carousels/carousel-card";
import { CarouselCover, CarouselStatusBadge, FlagChip } from "@/components/carousels/carousel-parts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { CAROUSEL_LINKS, daysInStatus, formatCarouselNumber, formatShortDate, slidesLabel } from "@/lib/carousels";
import { CarouselRow } from "@/lib/types";

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="rounded-2xl border px-3 py-2.5" style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)" }}>
      <div className="text-[10px] uppercase tracking-[0.18em]" style={{ color: "var(--theme-text-muted)" }}>
        {label}
      </div>
      <div className="mt-1 text-sm" style={{ color: "var(--theme-text)" }}>
        {value}
      </div>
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

  useEffect(() => {
    if (!carousel) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !confirmDelete && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [carousel, onClose, confirmDelete]);

  if (!carousel || typeof document === "undefined") return null;

  const status = store.statusById.get(carousel.status_id);
  const links = CAROUSEL_LINKS.filter((link) => carousel[link.key]);
  const history = store.events.filter((event) => event.carousel_id === carousel.id).slice(0, 12);
  const slides = slidesLabel(carousel);

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto backdrop-blur-2xl" style={{ background: "var(--theme-overlay)" }}>
      <div className="min-h-full p-0 sm:p-6">
        <div
          className="mx-auto min-h-screen max-w-6xl overflow-hidden border-0 sm:min-h-0 sm:rounded-[32px] sm:border"
          style={{ borderColor: "var(--theme-border)", background: "var(--theme-panel-bg)", boxShadow: "var(--theme-shadow)" }}
        >
          <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b px-4 py-4 backdrop-blur-2xl sm:px-6" style={{ borderColor: "var(--theme-border)", background: "var(--theme-panel-bg)" }}>
            <div className="flex min-w-0 items-baseline gap-3">
              <span className="text-3xl font-semibold tabular-nums sm:text-4xl" style={{ color: "var(--theme-text)" }}>
                {formatCarouselNumber(carousel.number)}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold sm:text-xl" style={{ color: "var(--theme-text)" }}>
                  {carousel.title}
                </h2>
                {carousel.project ? (
                  <div className="truncate text-sm" style={{ color: "var(--theme-text-muted)" }}>
                    {carousel.project}
                  </div>
                ) : null}
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Закрыть">
              <X className="h-5 w-5" />
            </Button>
          </header>

          <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
            <div className="space-y-4">
              <CarouselCover key={carousel.cover_url || "none"} src={carousel.cover_url} alt={carousel.title} className="mx-auto aspect-[4/5] max-w-[560px]" rounded="rounded-[26px]" />
              {carousel.preview_url ? (
                <div className="space-y-2">
                  <div className="label">Все слайды</div>
                  <a href={carousel.preview_url} target="_blank" rel="noreferrer" className="block">
                    <CarouselCover key={carousel.preview_url} src={carousel.preview_url} alt={`${carousel.title}: все слайды`} className="aspect-[16/10]" contain />
                  </a>
                </div>
              ) : null}
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={status} />}
                <span className="text-xs" style={{ color: "var(--theme-text-muted)" }}>
                  {daysInStatus(carousel, store.now)} дн. в статусе
                </span>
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
                      className="inline-flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-medium transition hover:bg-[var(--theme-surface-strong)]"
                      style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface)", color: "var(--theme-text)" }}
                    >
                      {link.label}
                      <ExternalLink className="h-4 w-4 opacity-60" />
                    </a>
                  ))}
                </div>
              ) : !store.editable ? (
                <div className="text-sm" style={{ color: "var(--theme-text-muted)" }}>
                  Ссылок пока нет
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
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
                  <div className="label">Заметки</div>
                  <p className="whitespace-pre-wrap rounded-2xl border px-4 py-3 text-sm leading-relaxed" style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)", color: "var(--theme-text)" }}>
                    {carousel.notes}
                  </p>
                </div>
              ) : null}

              {history.length ? (
                <div className="space-y-2">
                  <div className="label">История</div>
                  <ol className="space-y-1.5">
                    {history.map((event) => {
                      const eventStatus = event.status_id ? store.statusById.get(event.status_id) : undefined;
                      return (
                        <li key={event.id} className="flex items-center gap-2 text-sm" style={{ color: "var(--theme-text)" }}>
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: eventStatus?.color || "#94a3b8" }} />
                          <span className="w-16 shrink-0 tabular-nums" style={{ color: "var(--theme-text-muted)" }}>
                            {formatShortDate(event.changed_at)}
                          </span>
                          {eventStatus?.title || event.status_title}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ) : null}

              {store.editable ? (
                <div className="flex flex-wrap gap-2 border-t pt-4" style={{ borderColor: "var(--theme-border)" }}>
                  <Button size="sm" onClick={() => store.edit(carousel)}>
                    <Pencil className="h-4 w-4" />
                    Редактировать всё
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={sending || Boolean(carousel.feed_card_id)}
                    title={carousel.feed_card_id ? "Карточка уже создана в ленте" : "Создать карточку в ленте с этой обложкой и ссылкой"}
                    onClick={async () => {
                      setSending(true);
                      await onSendToFeed(carousel);
                      setSending(false);
                    }}
                  >
                    <Send className="h-4 w-4" />
                    {carousel.feed_card_id ? "Уже в ленте" : sending ? "Отправляю…" : "Отправить в ленту"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => store.update(carousel.id, { is_archived: !carousel.is_archived })}>
                    {carousel.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                    {carousel.is_archived ? "Из архива" : "В архив"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => store.update(carousel.id, { is_hidden: !carousel.is_hidden })}>
                    {carousel.is_hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    {carousel.is_hidden ? "Показать" : "Скрыть"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="h-4 w-4" />
                    Удалить
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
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
    </div>,
    document.body
  );
}
