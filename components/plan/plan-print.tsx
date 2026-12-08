"use client";

import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { coverUrl } from "@/components/plan/plan-ui";
import { slotKey, visibleWeeks, type PlanCard, type PlanSlots } from "@/lib/plan/board";
import { DAY_RU, monthTitleRu, planDate, plannerDayOrder, shortDateRu, weekRangeRu } from "@/lib/plan/dates";
import type { ProjectKey } from "@/lib/types";

/** The month on one A4 landscape page: weeks are rows, Monday–Thursday are columns. Shown only when printing. */
export const PlanPrint = forwardRef<HTMLDivElement, { account: ProjectKey; month: string; slots: PlanSlots; cards: Record<string, PlanCard> }>(
  function PlanPrint({ account, month, slots, cards }, ref) {
    const weeks = visibleWeeks(slots, account, month);

    return (
      <div ref={ref} className="print-only" style={{ color: "#1d1e20", fontSize: "8.5pt", lineHeight: 1.3 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "4mm" }}>
          <div style={{ fontSize: "20pt", fontWeight: 700, letterSpacing: "-0.03em" }}>
            План публикаций · {monthTitleRu(month)}
          </div>
          <div style={{ fontSize: "9pt", fontWeight: 700, letterSpacing: ".2em" }}>NOBÉL · {ACCOUNT_LABEL[account]}</div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead>
            <tr>
              <th style={{ ...th, width: "21mm" }} />
              {plannerDayOrder.map((day) => (
                <th key={day} style={th}>
                  {DAY_RU[day].long}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week} style={{ breakInside: "avoid" }}>
                <td style={{ ...td, verticalAlign: "top" }}>
                  <div style={{ fontWeight: 700 }}>Неделя {week.replace("week_", "")}</div>
                  <div style={{ color: "#5b5c5f" }}>{weekRangeRu(month, week)}</div>
                </td>
                {plannerDayOrder.map((day) => {
                  const date = planDate(month, week, day);
                  const main = cards[slots[slotKey({ account, month, week, day, pos: 0 })] || ""];
                  const alternatives = ([1, 2] as const)
                    .map((pos) => cards[slots[slotKey({ account, month, week, day, pos })] || ""])
                    .filter(Boolean);
                  const src = coverUrl(main);

                  return (
                    <td key={day} style={td}>
                      <div style={{ display: "flex", gap: "2.5mm" }}>
                        {main ? (
                          <div style={{ width: "13mm", height: "23mm", flexShrink: 0, background: "#eef0f3", overflow: "hidden" }}>
                            {src ? <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                          </div>
                        ) : null}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ color: "#8b8c8e", fontWeight: 700 }}>{date ? shortDateRu(date) : ""}</div>
                          <div style={{ fontWeight: 700, marginTop: "1mm" }}>{main ? main.title : "—"}</div>
                          {main?.project_name ? <div style={{ color: "#5b5c5f" }}>{main.project_name}</div> : null}
                          {alternatives.length ? (
                            <div style={{ color: "#5b5c5f", marginTop: "1mm" }}>Запасные: {alternatives.map((card) => card.title).join(", ")}</div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
);

const th = {
  textAlign: "left" as const,
  fontSize: "8pt",
  fontWeight: 700,
  letterSpacing: ".12em",
  textTransform: "uppercase" as const,
  color: "#8b8c8e",
  padding: "0 2mm 2mm",
  borderBottom: "0.3mm solid #1d1e20"
};

const td = {
  padding: "2.5mm 2mm",
  borderBottom: "0.2mm solid rgba(29,30,32,.18)",
  verticalAlign: "top" as const
};

/** Wait until the images inside an element have loaded (or failed), at most `timeout` ms. */
export function waitForImages(root: HTMLElement | null, timeout = 4000) {
  if (!root) return Promise.resolve();
  const pending = Array.from(root.querySelectorAll("img")).filter((img) => !img.complete);
  if (!pending.length) return Promise.resolve();
  return Promise.race([
    Promise.all(
      pending.map(
        (img) =>
          new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          })
      )
    ),
    new Promise((resolve) => window.setTimeout(resolve, timeout))
  ]).then(() => undefined);
}

/** «Скачать PDF»: render the print layout, wait for covers, open the system print dialog (→ «Сохранить как PDF»). */
export function usePlanPrint(documentTitle: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  const print = useCallback(async () => {
    flushSync(() => setPrinting(true));
    await waitForImages(ref.current);
    const previousTitle = document.title;
    document.title = documentTitle;
    window.print();
    document.title = previousTitle;
  }, [documentTitle]);

  return { ref, printing, print };
}
