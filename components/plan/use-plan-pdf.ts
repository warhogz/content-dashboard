"use client";

import { useCallback, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import type { PlannedWeek, ProjectKey } from "@/lib/types";

/** «PDF месяца» / «PDF» of a week: the file is made on the server (app/api/plan/pdf), so phones and computers get the same one. */
export function usePlanPdf({ account, month, saving }: { account: ProjectKey; month: string; saving: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const live = useRef({ saving });
  live.current = { saving };

  const download = useCallback(
    async (week: PlannedWeek | null) => {
      setBusy(true);
      try {
        // A reel placed a second ago must be in the file.
        for (let tries = 0; live.current.saving && tries < 40; tries += 1) await new Promise((resolve) => setTimeout(resolve, 150));

        const params = new URLSearchParams({ account, month, v: String(Date.now()) });
        if (week) params.set("week", week);
        const url = `/api/plan/pdf?${params}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(await response.text());
        await response.blob();

        // A real address, not a blob: iPhones save and open it properly.
        const link = document.createElement("a");
        link.href = url;
        link.download = "";
        document.body.append(link);
        link.click();
        link.remove();
      } catch (error) {
        console.error("Plan PDF", error);
        toast.push({ title: "PDF не скачался", description: "Попробуй ещё раз через минуту." });
      } finally {
        setBusy(false);
      }
    },
    [account, month, toast]
  );

  return { busy, download };
}
