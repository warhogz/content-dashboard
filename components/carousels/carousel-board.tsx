"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent
} from "@dnd-kit/core";
import { CalendarDays, Clock3 } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselCard, CarouselStatusSelect, DragHandle } from "@/components/carousels/carousel-card";
import { CarouselCover, CarouselStatusBadge, FlagChip, StatusDot, attentionStyle } from "@/components/carousels/carousel-parts";
import { daysInStatus, formatCarouselNumber, formatShortDate, slidesLabel } from "@/lib/carousels";
import { CarouselRow, CarouselStatusRow } from "@/lib/types";
import { cn } from "@/lib/utils";

// Drop where the pointer is; fall back to overlap (keyboard dragging has no pointer).
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

function DraggableCard({ carousel }: { carousel: CarouselRow }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: carousel.id });
  return (
    <div ref={setNodeRef} className={isDragging ? "opacity-30" : undefined}>
      <CarouselCard carousel={carousel} dragHandle={<DragHandle {...attributes} {...listeners} />} />
    </div>
  );
}

function Column({ status, items }: { status: CarouselStatusRow; items: CarouselRow[] }) {
  const store = useCarouselStore();
  const { setNodeRef, isOver } = useDroppable({ id: status.id, disabled: !store.editable });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex flex-col gap-3 rounded-[28px] border p-3 transition duration-200",
        // Empty columns stay narrow; columns with cards share the rest and lay cards out in several rows.
        items.length ? "min-w-[264px]" : "w-[264px] shrink-0",
        isOver ? "scale-[1.01]" : ""
      )}
      style={{
        borderColor: isOver ? `${status.color}99` : "var(--theme-border)",
        background: isOver ? `color-mix(in srgb, ${status.color} 10%, var(--theme-surface-soft))` : "var(--theme-surface-soft)",
        boxShadow: isOver ? `0 0 36px ${status.color}33` : "none",
        flex: items.length ? `${Math.min(items.length, 4)} 1 0` : undefined
      }}
    >
      <header className="flex items-center justify-between gap-2 px-1 pt-1">
        <div className="flex min-w-0 items-center gap-2">
          <StatusDot color={status.color} size={10} />
          <h3 className="truncate text-sm font-semibold" style={{ color: "var(--theme-text)" }}>
            {status.title}
          </h3>
        </div>
        <span className="rounded-full px-2 py-0.5 text-xs font-medium tabular-nums" style={{ background: "var(--theme-surface-strong)", color: "var(--theme-text-muted)" }}>
          {items.length}
        </span>
      </header>

      {items.length ? (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(216px, 1fr))" }}>
          {items.map((carousel) => (store.editable ? <DraggableCard key={carousel.id} carousel={carousel} /> : <CarouselCard key={carousel.id} carousel={carousel} />))}
        </div>
      ) : null}

      {!items.length ? (
        <div className="rounded-[22px] border border-dashed px-3 py-8 text-center text-xs" style={{ borderColor: "var(--theme-border)", color: "var(--theme-text-muted)" }}>
          {store.editable ? "Перетащи сюда карточку" : "Пусто"}
        </div>
      ) : null}
    </section>
  );
}

// A status with no carousels: a small chip instead of a whole column, still a drop target.
function EmptyStatusDrop({ status }: { status: CarouselStatusRow }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id });
  return (
    <div
      ref={setNodeRef}
      className={cn("inline-flex items-center gap-2 rounded-full border border-dashed px-3 py-2 text-sm transition duration-200", isOver ? "scale-105" : "")}
      style={{
        borderColor: isOver ? status.color : "var(--theme-border)",
        background: isOver ? `color-mix(in srgb, ${status.color} 16%, var(--theme-surface-soft))` : "var(--theme-surface-soft)",
        color: "var(--theme-text)"
      }}
    >
      <StatusDot color={status.color} />
      {status.title}
      <span className="tabular-nums" style={{ color: "var(--theme-text-muted)" }}>
        0
      </span>
    </div>
  );
}

// Phone layout: one list grouped by status.
function MobileRow({ carousel }: { carousel: CarouselRow }) {
  const store = useCarouselStore();
  const status = store.statusById.get(carousel.status_id);
  const slides = slidesLabel(carousel);

  return (
    <article
      className="flex gap-3 rounded-[22px] border p-2.5"
      style={{ background: "var(--theme-surface)", ...attentionStyle(carousel.flags) }}
      onClick={() => store.open(carousel)}
    >
      <CarouselCover key={carousel.cover_url || "none"} src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] w-[72px] shrink-0" rounded="rounded-[16px]" small />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-semibold tabular-nums leading-none" style={{ color: "var(--theme-text)" }}>
            {formatCarouselNumber(carousel.number)}
          </span>
          <span className="truncate text-sm font-medium" style={{ color: "var(--theme-text)" }}>
            {carousel.title}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs" style={{ color: "var(--theme-text-muted)" }}>
          {carousel.project ? <span className="truncate">{carousel.project}</span> : null}
          {slides ? <span>{slides}</span> : null}
          {carousel.publish_on ? (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3 w-3" />
              {formatShortDate(carousel.publish_on)}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-3 w-3" />
            {daysInStatus(carousel, store.now)} дн.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={status} />}
          {carousel.flags.map((flag) => (
            <FlagChip key={flag} flag={flag} />
          ))}
        </div>
      </div>
    </article>
  );
}

export function CarouselBoard({ carousels, statuses }: { carousels: CarouselRow[]; statuses: CarouselStatusRow[] }) {
  const store = useCarouselStore();
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const grouped = useMemo(
    () =>
      statuses.map((status) => ({
        status,
        items: carousels.filter((carousel) => carousel.status_id === status.id)
      })),
    [carousels, statuses]
  );
  const active = activeId ? carousels.find((carousel) => carousel.id === activeId) : null;

  const onDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));
  const onDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const carousel = carousels.find((item) => item.id === event.active.id);
    const target = event.over?.id ? String(event.over.id) : null;
    if (carousel && target && target !== carousel.status_id) store.update(carousel.id, { status_id: target });
  };

  return (
    <>
      <div className="hidden md:block">
        <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
          {store.editable && grouped.some(({ items }) => !items.length) ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-xs" style={{ color: "var(--theme-text-muted)" }}>
                Пустые статусы, можно перетащить сюда:
              </span>
              {grouped
                .filter(({ items }) => !items.length)
                .map(({ status }) => (
                  <EmptyStatusDrop key={status.id} status={status} />
                ))}
            </div>
          ) : null}
          <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
            <div className="flex items-start gap-4">
              {grouped
                .filter(({ items }) => items.length || grouped.every((group) => !group.items.length))
                .map(({ status, items }) => (
                  <Column key={status.id} status={status} items={items} />
                ))}
            </div>
          </div>
          <DragOverlay dropAnimation={null}>{active ? <div className="w-[248px]"><CarouselCard carousel={active} dragging /></div> : null}</DragOverlay>
        </DndContext>
      </div>

      <div className="space-y-6 md:hidden">
        {grouped
          .filter(({ items }) => items.length)
          .map(({ status, items }) => (
            <section key={status.id} className="space-y-2.5">
              <header className="flex items-center gap-2 px-1">
                <StatusDot color={status.color} size={10} />
                <h3 className="text-sm font-semibold" style={{ color: "var(--theme-text)" }}>
                  {status.title}
                </h3>
                <span className="text-xs tabular-nums" style={{ color: "var(--theme-text-muted)" }}>
                  {items.length}
                </span>
              </header>
              {items.map((carousel) => (
                <MobileRow key={carousel.id} carousel={carousel} />
              ))}
            </section>
          ))}
      </div>
    </>
  );
}
