import { carouselUuid, isCarouselItem, parseSlotKey, slotDate, type PlanSlots } from "@/lib/plan/board";
import { toIsoDate } from "@/lib/plan/dates";
import { todayDate } from "@/lib/time";
import type { ProjectKey } from "@/lib/types";

/** Where a reel or a carousel stands in the plan: the date shown on its card. */
export type PlanPlace = {
  /** "2026-12-18" */
  iso: string;
  day: number;
  month: number;
  /** Only as a backup that day. */
  backup: boolean;
  /** The day has passed. Shown in its own colour while the item is not marked published. */
  past: boolean;
  today: boolean;
};

/**
 * reel id / carousel uuid → its date in the plan of this account.
 * The nearest day from today on (the main place before a backup on the same day);
 * when every day has passed, the last one.
 */
export function planPlaces(slots: PlanSlots, account: ProjectKey, now: Date | number = Date.now()) {
  const todayIso = toIsoDate(todayDate(now));
  const all = new Map<string, Array<{ iso: string; date: Date; backup: boolean }>>();
  for (const [key, itemId] of Object.entries(slots)) {
    const ref = parseSlotKey(key);
    if (ref.account !== account) continue;
    const date = slotDate(ref);
    if (!date) continue;
    const id = isCarouselItem(itemId) ? carouselUuid(itemId) : itemId;
    const list = all.get(id) ?? [];
    list.push({ iso: toIsoDate(date), date, backup: ref.pos !== 0 });
    all.set(id, list);
  }

  const result = new Map<string, PlanPlace>();
  for (const [id, list] of all) {
    list.sort((a, b) => a.iso.localeCompare(b.iso) || Number(a.backup) - Number(b.backup));
    const pick = list.find((item) => item.iso >= todayIso) ?? list[list.length - 1];
    result.set(id, { iso: pick.iso, day: pick.date.getDate(), month: pick.date.getMonth(), backup: pick.backup, past: pick.iso < todayIso, today: pick.iso === todayIso });
  }
  return result;
}
