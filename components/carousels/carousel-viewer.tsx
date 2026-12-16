"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, ArrowUpRight, Clock, Eye, EyeOff, FileText, FlaskConical, FolderOpen, Instagram, Lightbulb, Pencil, PenTool, RotateCcw, Send, Trash2 } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselQuickEdit } from "@/components/carousels/carousel-card";
import { ATTENTION_COLOR, CarouselCover, FlagChip, StatusDot } from "@/components/carousels/carousel-parts";
import { CardShots } from "@/components/card-shots";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { CAROUSEL_LINKS, CAROUSEL_SLUG, STUCK_AFTER_DAYS, daysInStatus, formatCarouselNumber, formatShortDate, shownFlags, slidesLabel, carouselShelf, SHELF_TITLE } from "@/lib/carousels";
import { CarouselRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const LINK_ICON = {
  dropbox_url: FolderOpen,
  figma_url: PenTool,
  texts_url: FileText,
  instagram_url: Instagram
} as const;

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
  onDelete
}: {
  open?: boolean;
  carousel: CarouselRow | null;
  onClose: () => void;
  onDelete: (carousel: CarouselRow) => void;
}) {
  const store = useCarouselStore();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!carousel) return null;

  const status = store.statusById.get(carousel.status_id);
  const links = CAROUSEL_LINKS.filter((link) => carousel[link.key]);
  const history = store.events.filter((event) => event.carousel_id === carousel.id).slice(0, 12);
  const slides = slidesLabel(carousel);
  const days = daysInStatus(carousel, store.now);
  const publishedStatus = store.statuses.find((item) => item.slug === CAROUSEL_SLUG.published);
  const readyStatus = store.statuses.find((item) => item.slug === CAROUSEL_SLUG.ready);
  const isPublished = Boolean(publishedStatus && carousel.status_id === publishedStatus.id);
  const trial = carousel.flags.includes("trial");
  const shelf = carouselShelf(carousel);

  // The switch moves the carousel to «Опубликовано» and back to «Готово». Works without signing in, like on reels.
  const togglePublished = () => {
    if (publishedStatus) store.marks(carousel, { published: !isPublished });
  };

  // Statistics appear after the carousel is out: then the block stands above the links, before that — under them.
  const shots = <CardShots key={`shots-${carousel.id}`} kind="carousel" id={carousel.id} className={isPublished ? "mt-4" : "mt-2"} />;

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
            {shelf ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)]">
                · <span className="h-[7px] w-[7px] rounded-full" style={{ background: `var(--state-${shelf})` }} /> {SHELF_TITLE[shelf]}
              </span>
            ) : null}
          </div>
          <h2 className="display mt-3 pr-12 text-[30px] sm:text-[40px]">
            <span className="num mr-3 tabular-nums">{formatCarouselNumber(carousel.number)}</span>
            {carousel.title}
            {carousel.project ? <span className="display-sub">{carousel.project}</span> : null}
          </h2>

          {publishedStatus && !carousel.is_archived ? (
            <div
              role="presentation"
              onClick={togglePublished}
              className={cn(
                "mt-5 flex h-[68px] w-full cursor-pointer select-none items-center gap-3 rounded-[24px] pl-5 pr-3.5 text-left transition-all duration-300 sm:mt-7 sm:h-[72px]",
                isPublished
                  ? trial
                    ? "bg-[linear-gradient(135deg,rgba(222,138,69,.08),rgba(241,174,116,.16))] shadow-[inset_0_0_0_1px_rgba(201,105,42,.22)]"
                    : "bg-[linear-gradient(135deg,rgba(47,125,79,.07),rgba(109,191,139,.14))] shadow-[inset_0_0_0_1px_rgba(47,125,79,.2)]"
                  : "bg-white shadow-[inset_0_0_0_1px_var(--hair)]"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-medium">
                  {trial ? (isPublished ? "Выложена пробно" : "Ещё не выложена пробно") : isPublished ? "Опубликована" : "Не опубликована"}
                </span>
                <span className={cn("mt-0.5 block truncate text-[12px]", isPublished ? (trial ? "text-[#b8632a]" : "text-[var(--pub)]") : "text-[var(--ink-soft)]")}>
                  {isPublished
                    ? `${carousel.published_at ? `вышла ${formatShortDate(carousel.published_at)} · ` : ""}нажми, чтобы снять`
                    : trial
                      ? "нажми, когда выложишь пробно"
                      : "нажми, когда выложишь в Instagram"}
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
                className={cn("switch switch-lg", trial && "switch-trial")}
              />
            </div>
          ) : null}

          {/* «Пробный режим», also without signing in. */}
          {!carousel.is_archived && !isPublished && !trial ? (
            <button
              type="button"
              onClick={() => store.marks(carousel, { trial: true })}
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

          {trial && !isPublished ? (
            <button
              type="button"
              onClick={() => store.marks(carousel, { trial: false })}
              className="mt-1 inline-flex h-10 items-center gap-2 self-start rounded-full px-2 text-[13px] text-[var(--ink-soft)] transition hover:text-[var(--ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Убрать из пробного режима
            </button>
          ) : null}

          {trial && isPublished ? (
            <button
              type="button"
              onClick={() => store.marks(carousel, { trial: false })}
              className="mt-2 flex h-12 w-full items-center gap-2.5 rounded-[18px] bg-white px-4 text-left text-[13px] shadow-[inset_0_0_0_1px_var(--hair)] transition hover:shadow-[inset_0_0_0_1px_var(--hair-strong)] active:scale-[.99]"
            >
              <Send className="h-4 w-4 shrink-0 text-[var(--pub)]" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">Показали всем подписчикам</span>
                <span className="text-[var(--ink-soft)]"> · станет «Опубликована»</span>
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" />
            </button>
          ) : null}

          {/* «Креативы» and «Отложенные»: anyone can put a carousel there and take it back, without signing in. */}
          {!carousel.is_archived ? (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {shelf ? (
                <ShelfButton icon={<RotateCcw className="h-4 w-4 shrink-0 text-[var(--state-ready)]" />} label="Вернуть в работу" onClick={() => store.marks(carousel, { shelf: null })} />
              ) : null}
              {shelf !== "creative" ? (
                <ShelfButton icon={<Lightbulb className="h-4 w-4 shrink-0 text-[var(--state-creative)]" />} label="В креативы" onClick={() => store.marks(carousel, { shelf: "creative" })} />
              ) : null}
              {shelf !== "postponed" ? (
                <ShelfButton icon={<Clock className="h-4 w-4 shrink-0 text-[var(--state-postponed)]" />} label="Отложить" onClick={() => store.marks(carousel, { shelf: "postponed" })} />
              ) : null}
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
          ) : shownFlags(carousel.flags).length ? (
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

          {/* Working notes are for those who edit, not for everyone who opens the site. */}
          {store.editable && carousel.notes ? <p className="mt-3 whitespace-pre-wrap rounded-[18px] bg-[rgba(18,17,19,.035)] px-4 py-3 text-[14px] leading-relaxed">{carousel.notes}</p> : null}

          {isPublished ? shots : null}

          {links.length ? (
            <div className={cn("grid gap-2 sm:grid-cols-2", isPublished ? "mt-2" : "mt-4")}>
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

          {isPublished ? null : shots}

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
