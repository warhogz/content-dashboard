"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/toast";

/** Downloads a PDF made on the server: checks it loads, then saves it from the same address (iPhones open a real address properly). */
export function usePdfDownload() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const download = useCallback(
    async (url: string) => {
      setBusy(true);
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(await response.text());
        await response.blob();
        const link = document.createElement("a");
        link.href = url;
        link.download = "";
        document.body.append(link);
        link.click();
        link.remove();
        return true;
      } catch (error) {
        console.error("PDF", error);
        toast.push({ title: "PDF не скачался", description: "Попробуй ещё раз через минуту." });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [toast]
  );

  return { busy, download };
}
