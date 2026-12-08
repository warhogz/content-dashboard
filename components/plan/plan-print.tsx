"use client";

import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { coverUrl } from "@/components/plan/plan-ui";
import { monthStats, slotKey, visibleWeeks, type PlanCard, type PlanSlots } from "@/lib/plan/board";
import { DAY_RU, monthTitleRu, planDate, plannerDayOrder, shortDateRu, weekRangeRu } from "@/lib/plan/dates";
import type { ProjectKey } from "@/lib/types";

const WINE = "#6e2639";
const INK = "#121113";
const SOFT = "#6d6a6c";
const FAINT = "#a6a2a3";

/** The month on one A4 landscape page: weeks are rows, Monday–Thursday are columns. Shown only when printing. */
export const PlanPrint = forwardRef<HTMLDivElement, { account: ProjectKey; month: string; slots: PlanSlots; cards: Record<string, PlanCard> }>(
  function PlanPrint({ account, month, slots, cards }, ref) {
    const weeks = visibleWeeks(slots, account, month);
    const stats = monthStats(slots, account, month);

    return (
      <div
        ref={ref}
        className="print-only"
        style={{ color: INK, fontSize: "8.5pt", lineHeight: 1.3, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
      >
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "8mm", marginBottom: "5mm" }}>
          <div>
            <div style={{ fontSize: "7.5pt", fontWeight: 600, letterSpacing: ".24em", color: WINE }}>NOBÉL · {ACCOUNT_LABEL[account]}</div>
            <div style={{ fontSize: "24pt", fontWeight: 500, letterSpacing: "-0.04em", lineHeight: 1, marginTop: "2mm" }}>
              План публикаций <span style={{ color: FAINT, fontWeight: 400 }}>{monthTitleRu(month).toLowerCase()}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "2mm" }}>
            <Stat label="запланировано" value={`${stats.planned}/${stats.total}`} dark />
            <Stat label="запасных" value={String(stats.backups)} />
            <Stat label="свободно" value={String(stats.empty)} />
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0", tableLayout: "fixed" }}>
          <thead>
            <tr>
              <th style={{ ...th, width: "22mm" }} />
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
                  <div style={{ fontWeight: 600, fontSize: "10pt", letterSpacing: "-0.02em" }}>Неделя {week.replace("week_", "")}</div>
                  <div style={{ color: SOFT, marginTop: "0.5mm" }}>{weekRangeRu(month, week)}</div>
                  <div style={{ display: "flex", gap: "0.8mm", marginTop: "2mm" }}>
                    {plannerDayOrder.map((day) => (
                      <span
                        key={day}
                        style={{
                          width: "1.4mm",
                          height: "3.4mm",
                          borderRadius: "1mm",
                          background: slots[slotKey({ account, month, week, day, pos: 0 })] ? WINE : "rgba(18,17,19,.12)"
                        }}
                      />
                    ))}
                  </div>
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
                          <div style={{ width: "15mm", height: "19mm", flexShrink: 0, background: "#e2dfdb", overflow: "hidden", borderRadius: "2.2mm" }}>
                            {src ? <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
                          </div>
                        ) : (
                          <div
                            style={{
                              width: "15mm",
                              height: "19mm",
                              flexShrink: 0,
                              borderRadius: "2.2mm",
                              border: "0.25mm dashed rgba(18,17,19,.22)",
                              background: "repeating-linear-gradient(135deg, rgba(18,17,19,.05) 0 1.2mm, transparent 1.2mm 2.4mm)"
                            }}
                          />
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ color: WINE, fontWeight: 600, fontSize: "7.5pt" }}>{date ? shortDateRu(date) : ""}</div>
                          <div style={{ fontWeight: 600, marginTop: "0.8mm", color: main ? INK : FAINT }}>{main ? main.title : "свободно"}</div>
                          {main?.project_name ? <div style={{ color: SOFT }}>{main.project_name}</div> : null}
                          {alternatives.length ? (
                            <div style={{ color: SOFT, marginTop: "1.2mm", fontSize: "7.5pt" }}>
                              <span style={{ color: FAINT }}>Запасные: </span>
                              {alternatives.map((card) => card.title).join(", ")}
                            </div>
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

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4mm", color: FAINT, fontSize: "7pt" }}>
          <span>NOBÉL Content · план {ACCOUNT_LABEL[account]}</span>
          <span>{monthTitleRu(month)}</span>
        </div>
      </div>
    );
  }
);

function Stat({ label, value, dark }: { label: string; value: string; dark?: boolean }) {
  return (
    <div
      style={{
        minWidth: "24mm",
        padding: "2mm 3mm",
        borderRadius: "3mm",
        background: dark ? "linear-gradient(135deg,#4c1525 0%,#7a2c41 48%,#a9506a 100%)" : "#f1eeeb",
        color: dark ? "#fff" : INK
      }}
    >
      <div style={{ fontSize: "14pt", fontWeight: 400, letterSpacing: "-0.04em", lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: "7pt", marginTop: "1mm", color: dark ? "rgba(255,255,255,.7)" : SOFT }}>{label}</div>
    </div>
  );
}

const th = {
  textAlign: "left" as const,
  fontSize: "7.5pt",
  fontWeight: 600,
  letterSpacing: ".14em",
  textTransform: "uppercase" as const,
  color: WINE,
  padding: "0 2mm 2mm",
  borderBottom: `0.35mm solid ${INK}`
};

const td = {
  padding: "2.6mm 2mm",
  borderBottom: "0.2mm solid rgba(18,17,19,.12)",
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
