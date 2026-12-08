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
import { useCarouselPick, useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselCard, DragHandle } from "@/components/carousels/carousel-card";
import { StatusDot } from "@/components/carousels/carousel-parts";
import { CarouselRow, CarouselStatusRow } from "@/lib/types";
import { cn } from "@/lib/utils";

// Drop where the pointer is; fall back to overlap (keyboard dragging has no pointer).
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

function DraggableCard({ carousel, index }: { carousel: CarouselRow; index: number }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: carousel.id });
  return (
    <div ref={setNodeRef} className={cn("transition-opacity duration-300", isDragging && "opacity-25")}>
      <CarouselCard carousel={carousel} index={index} dragHandle={<DragHandle {...attributes} {...listeners} />} />
    </div>
  );
}

function ColumnHead({ status, count }: { status: CarouselStatusRow; count: number }) {
  return (
    <header className="flex items-center gap-2.5 px-1.5 pt-0.5">
      <StatusDot color={status.color} size={8} />
      <h3 className="min-w-0 truncate text-[15px] font-medium tracking-[-0.02em]">{status.title}</h3>
      <span className="ml-auto grid h-7 min-w-7 place-items-center rounded-full bg-white/80 px-2 text-[12px] font-medium tabular-nums shadow-[inset_0_0_0_1px_var(--hair)]">{count}</span>
    </header>
  );
}

function Column({ status, items, offset }: { status: CarouselStatusRow; items: CarouselRow[]; offset: number }) {
  const store = useCarouselStore();
  const pick = useCarouselPick();
  const { setNodeRef, isOver } = useDroppable({ id: status.id, disabled: !store.editable });

  return (
    <section
      ref={setNodeRef}
      className={cn("glass noise flex flex-col gap-3 rounded-[30px] p-2.5 transition-[box-shadow,background] duration-300", items.length ? "min-w-[250px]" : "w-[250px] shrink-0")}
      style={{
        // Columns with cards share the width and lay cards out in several rows.
        flex: items.length ? `${Math.min(items.length, 4)} 1 0` : undefined,
        background: isOver ? `linear-gradient(180deg, color-mix(in srgb, ${status.color} 14%, rgba(255,255,255,.8)), color-mix(in srgb, ${status.color} 6%, rgba(255,255,255,.55)))` : undefined,
        boxShadow: isOver ? `0 0 0 2px ${status.color}, 0 24px 60px -24px rgba(18,17,19,.28)` : undefined
      }}
    >
      <ColumnHead status={status} count={items.length} />

      {items.length ? (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
          {items.map((carousel, index) =>
            store.editable && !pick.picking ? (
              <DraggableCard key={carousel.id} carousel={carousel} index={offset + index} />
            ) : (
              <CarouselCard key={carousel.id} carousel={carousel} index={offset + index} />
            )
          )}
        </div>
      ) : (
        <div className="grid place-items-center rounded-[22px] border border-dashed border-[rgba(18,17,19,.14)] bg-[repeating-linear-gradient(135deg,rgba(18,17,19,.03)_0_6px,transparent_6px_12px)] px-3 py-10 text-center text-[13px] text-[var(--ink-faint)]">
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
      className={cn("inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-all duration-300 [transition-timing-function:var(--spring)]", isOver ? "scale-105 text-[var(--ink)]" : "text-[var(--ink-soft)]")}
      style={{
        background: isOver ? `color-mix(in srgb, ${status.color} 16%, white)` : "rgba(255,255,255,.55)",
        boxShadow: isOver ? `inset 0 0 0 1.5px ${status.color}` : "inset 0 0 0 1px rgba(18,17,19,.12)"
      }}
    >
      <StatusDot color={status.color} size={7} />
      {status.title}
    </div>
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

  // Columns that are shown, with a running index so cards rise one after another.
  const shown = useMemo(() => {
    let offset = 0;
    return grouped
      .filter(({ items }) => items.length || grouped.every((group) => !group.items.length))
      .map((group) => {
        const entry = { ...group, offset };
        offset += group.items.length;
        return entry;
      });
  }, [grouped]);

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
        <DndContext id="carousel-board" sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
          {store.editable && grouped.some(({ items }) => !items.length) ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[13px] text-[var(--ink-soft)]">Пустые статусы — можно перетащить сюда:</span>
              {grouped
                .filter(({ items }) => !items.length)
                .map(({ status }) => (
                  <EmptyStatusDrop key={status.id} status={status} />
                ))}
            </div>
          ) : null}
          <div className="-mx-6 overflow-x-auto px-6 pb-6 pt-1 lg:-mx-10 lg:px-10">
            <div className="flex items-start gap-4">
              {shown.map(({ status, items, offset }) => (
                <Column key={status.id} status={status} items={items} offset={offset} />
              ))}
            </div>
          </div>
          <DragOverlay dropAnimation={null}>
            {active ? (
              <div className="w-[220px]">
                <CarouselCard carousel={active} dragging />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
      ) : null}

      <div className="space-y-7 md:hidden">
        {shown
          .filter(({ items }) => items.length)
          .map(({ status, items, offset }) => (
            <section key={status.id} className="space-y-3">
              <ColumnHead status={status} count={items.length} />
              <div className="grid grid-cols-2 gap-2.5">
                {items.map((carousel, index) => (
                  <CarouselCard key={carousel.id} carousel={carousel} index={offset + index} />
                ))}
              </div>
            </section>
          ))}
      </div>
    </>
  );
}
