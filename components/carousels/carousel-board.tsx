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
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselCard, CarouselMeta, CarouselStatusSelect, DragHandle } from "@/components/carousels/carousel-card";
import { CarouselCover, CarouselStatusBadge, FlagChip, StatusDot, attentionColor } from "@/components/carousels/carousel-parts";
import { formatCarouselNumber } from "@/lib/carousels";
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
      className={cn("flex flex-col gap-3 rounded-[28px] border p-2.5 transition-colors duration-150", items.length ? "min-w-[248px]" : "w-[248px] shrink-0")}
      style={{
        // Columns with cards share the width and lay cards out in several rows.
        flex: items.length ? `${Math.min(items.length, 4)} 1 0` : undefined,
        borderColor: isOver ? status.color : "transparent",
        background: isOver ? `color-mix(in srgb, ${status.color} 8%, white)` : "rgba(16,24,40,.035)"
      }}
    >
      <header className="flex items-center gap-2 px-2 pt-1.5">
        <StatusDot color={status.color} size={8} />
        <h3 className="min-w-0 truncate text-[14px] font-bold text-[var(--ink)]">{status.title}</h3>
        <span className="ml-auto flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-2 text-[12px] font-bold tabular-nums text-[var(--ink)]">{items.length}</span>
      </header>

      {items.length ? (
        <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(208px, 1fr))" }}>
          {items.map((carousel) => (store.editable ? <DraggableCard key={carousel.id} carousel={carousel} /> : <CarouselCard key={carousel.id} carousel={carousel} />))}
        </div>
      ) : (
        <div className="rounded-[20px] border border-dashed border-[var(--hair-strong)] px-3 py-8 text-center text-[13px] text-[var(--ink-faint)]">
          {store.editable ? "Перетащи сюда карточку" : "Пусто"}
        </div>
      )}
    </section>
  );
}

// A status with no carousels: a small chip instead of a whole column, still a drop target.
function EmptyStatusDrop({ status }: { status: CarouselStatusRow }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id });
  return (
    <div
      ref={setNodeRef}
      className="inline-flex h-9 items-center gap-2 rounded-full border border-dashed px-3.5 text-[13px] font-semibold text-[var(--ink-soft)] transition-colors"
      style={{
        borderColor: isOver ? status.color : "var(--hair-strong)",
        background: isOver ? `color-mix(in srgb, ${status.color} 10%, white)` : "transparent"
      }}
    >
      <StatusDot color={status.color} />
      {status.title}
    </div>
  );
}

// Phone layout: one list grouped by status.
function MobileRow({ carousel }: { carousel: CarouselRow }) {
  const store = useCarouselStore();
  const status = store.statusById.get(carousel.status_id);
  const attention = attentionColor(carousel.flags);

  return (
    <article
      className="flex gap-3 rounded-[22px] bg-white p-2 shadow-[0_1px_2px_rgba(16,24,40,.04),0_6px_20px_rgba(16,24,40,.05)] active:scale-[.99]"
      style={{ outline: attention ? `2px solid ${attention}` : undefined, outlineOffset: -2, opacity: carousel.is_archived || carousel.is_hidden ? 0.6 : 1 }}
      onClick={() => store.open(carousel)}
    >
      <CarouselCover src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] w-[76px] shrink-0 rounded-[16px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5 pr-1">
        <div className="flex items-baseline gap-2">
          <span className="text-[19px] font-bold leading-none tracking-[-0.04em] tabular-nums text-[var(--ink)]">{formatCarouselNumber(carousel.number)}</span>
          <span className="truncate text-[14px] font-bold text-[var(--ink)]">{carousel.title}</span>
        </div>
        {carousel.project ? <div className="-mt-0.5 truncate text-[12px] text-[var(--ink-soft)]">{carousel.project}</div> : null}
        <CarouselMeta carousel={carousel} />
        <div className="mt-auto flex flex-wrap items-center gap-1.5">
          {store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={status} />}
          {carousel.flags.map((flag) => (
            <FlagChip key={flag} flag={flag} />
          ))}
        </div>
      </div>
    </article>
  );
}

// `desktop={false}` renders only the phone list (used under the table view on phones).
export function CarouselBoard({ carousels, statuses, desktop = true }: { carousels: CarouselRow[]; statuses: CarouselStatusRow[]; desktop?: boolean }) {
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
      {desktop ? (
      <div className="hidden md:block">
        <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
          {store.editable && grouped.some(({ items }) => !items.length) ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[13px] text-[var(--ink-faint)]">Пустые статусы — можно перетащить сюда:</span>
              {grouped
                .filter(({ items }) => !items.length)
                .map(({ status }) => (
                  <EmptyStatusDrop key={status.id} status={status} />
                ))}
            </div>
          ) : null}
          <div className="-mx-6 overflow-x-auto px-6 pb-4 lg:-mx-10 lg:px-10">
            <div className="flex items-start gap-3">
              {grouped
                .filter(({ items }) => items.length || grouped.every((group) => !group.items.length))
                .map(({ status, items }) => (
                  <Column key={status.id} status={status} items={items} />
                ))}
            </div>
          </div>
          <DragOverlay dropAnimation={null}>
            {active ? (
              <div className="w-[232px]">
                <CarouselCard carousel={active} dragging />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
      ) : null}

      <div className="space-y-7 md:hidden">
        {grouped
          .filter(({ items }) => items.length)
          .map(({ status, items }) => (
            <section key={status.id} className="space-y-2">
              <header className="flex items-center gap-2 px-0.5 pb-0.5">
                <StatusDot color={status.color} size={8} />
                <h3 className="text-[15px] font-bold text-[var(--ink)]">{status.title}</h3>
                <span className="text-[13px] font-semibold tabular-nums text-[var(--ink-faint)]">{items.length}</span>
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
