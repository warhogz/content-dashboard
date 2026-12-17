"use client";

import { createContext, useContext } from "react";
import type { CarouselPatch } from "@/lib/supabase/carousel-actions";
import { CarouselRow, CarouselStatusEventRow, CarouselStatusRow } from "@/lib/types";
import type { CarouselShelf } from "@/lib/carousels";
import type { PlanPlace } from "@/lib/plan/placed";

export type CarouselStore = {
  editable: boolean;
  statuses: CarouselStatusRow[];
  statusById: Map<string, CarouselStatusRow>;
  events: CarouselStatusEventRow[];
  /** Typed labels already used on carousels («ждём текст от Ксюши»), most used first. */
  labels: string[];
  now: Date;
  update: (id: string, patch: CarouselPatch) => Promise<boolean>;
  /** «Опубликована» / «Пробный режим»: work without signing in. */
  marks: (carousel: CarouselRow, change: { published?: boolean; trial?: boolean; shelf?: CarouselShelf | null }) => Promise<boolean>;
  open: (carousel: CarouselRow) => void;
  edit: (carousel: CarouselRow) => void;
  uploadImage: (file: File) => Promise<string | null>;
  /** carousel id → its date in the plan («В плане · 18 дек» on the card). */
  planned?: Map<string, PlanPlace>;
};

export const CarouselStoreContext = createContext<CarouselStore | null>(null);

export function useCarouselStore() {
  const store = useContext(CarouselStoreContext);
  if (!store) throw new Error("CarouselStoreContext is missing");
  return store;
}

/* ---------- Picking carousels for the PDF ---------- */

export type CarouselPick = {
  picking: boolean;
  picked: Set<string>;
  toggle: (id: string) => void;
};

export const CarouselPickContext = createContext<CarouselPick>({ picking: false, picked: new Set(), toggle: () => undefined });

export function useCarouselPick() {
  return useContext(CarouselPickContext);
}
