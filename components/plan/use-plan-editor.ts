"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { applyClearWeek, applyMove, applySet, slotKey, type PlanSlots, type SlotRef } from "@/lib/plan/board";
import { clearPlanWeekAction, movePlanSlotAction, setPlanSlotAction, type PlanActionResult } from "@/lib/supabase/planner-actions";
import type { PlannedWeek, ProjectKey } from "@/lib/types";

function input(ref: SlotRef) {
  return { account: ref.account, month: ref.month, week: ref.week, day: ref.day, pos: ref.pos };
}

/**
 * Plan state for the editor. Every change shows up at once; the server call runs in the background
 * and, if it fails, only the slots this change touched are put back.
 */
export function usePlanEditor(initial: PlanSlots) {
  const toast = useToast();
  const [slots, setSlots] = useState(initial);
  const slotsRef = useRef(initial);
  const [saving, setSaving] = useState(0);
  const previewNoticeShown = useRef(false);

  const commit = useCallback(
    (next: PlanSlots, save: () => Promise<PlanActionResult>, success: string, warning?: string) => {
      const before = slotsRef.current;
      if (next === before) return;
      slotsRef.current = next;
      setSlots(next);
      setSaving((count) => count + 1);

      const revert = (message: string) => {
        const now = { ...slotsRef.current };
        for (const key of new Set([...Object.keys(before), ...Object.keys(next)])) {
          if (before[key] === next[key] || now[key] !== next[key]) continue;
          if (before[key]) now[key] = before[key];
          else delete now[key];
        }
        slotsRef.current = now;
        setSlots(now);
        toast.push({ title: "Не сохранилось", description: message });
      };

      save()
        .then((result) => {
          if (result.ok) {
            toast.push({ title: success, description: warning });
          } else if (result.preview) {
            if (!previewNoticeShown.current) toast.push({ title: "Локальный просмотр", description: result.message });
            previewNoticeShown.current = true;
          } else {
            revert(result.message);
          }
        })
        .catch(() => revert("Нет связи с сервером. Попробуйте ещё раз."))
        .finally(() => setSaving((count) => count - 1));
    },
    [toast]
  );

  const actions = useMemo(
    () => ({
      set(ref: SlotRef, cardId: string | null, success: string, warning?: string) {
        if ((slotsRef.current[slotKey(ref)] || null) === cardId) return slotsRef.current;
        const next = applySet(slotsRef.current, ref, cardId);
        commit(next, () => setPlanSlotAction(input(ref), cardId), success, warning);
        return next;
      },
      move(from: SlotRef, to: SlotRef, success: string) {
        const next = applyMove(slotsRef.current, from, to);
        commit(next, () => movePlanSlotAction(input(from), input(to)), success);
        return next;
      },
      clearWeek(account: ProjectKey, month: string, week: PlannedWeek) {
        const next = applyClearWeek(slotsRef.current, account, month, week);
        commit(next, () => clearPlanWeekAction({ account, month, week }), "Неделя очищена");
        return next;
      }
    }),
    [commit]
  );

  return { slots, slotsRef, saving: saving > 0, ...actions };
}
