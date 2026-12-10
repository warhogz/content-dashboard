"use client";

import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { coverUrl } from "@/components/plan/plan-ui";
import { isTrashCard, monthStats, slotKey, visibleWeeks, type PlanCard, type PlanSlots } from "@/lib/plan/board";
import { DAY_RU, monthTitleRu, planDate, plannerDayOrder, shortDateRu, weekRangeRu } from "@/lib/plan/dates";
import { cleanRefUrl, shortDate } from "@/lib/reels";
import type { PlannedDay, PlannedWeek, ProjectKey } from "@/lib/types";

const WINE = "#6e2639";
const INK = "#121113";
const SOFT = "#6d6a6c";
const FAINT = "#a6a2a3";
const GREEN = "#2f7d4f";
const AMBER = "#b8632a";

/** «Рилс · Готов», «YouTube · Пробный», «Рилс · Корзина». */
function formatName(card: PlanCard) {
  return card.type_slug === "youtube" ? "YouTube" : "Рилс";
}

function stateName(card: PlanCard) {
  if (isTrashCard(card)) return { label: "Корзина", color: SOFT };
  if (card.status_slug === "trial") return { label: "Пробный", color: AMBER };
  return { label: "Готов", color: INK };
}

function CardFacts({ card }: { card: PlanCard }) {
  const state = stateName(card);
  return (
    <div style={{ fontSize: "7pt", color: SOFT, marginTop: "0.6mm" }}>
      {formatName(card)} · <span style={{ color: state.color }}>{state.label}</span>
      {card.published_at ? <span style={{ color: GREEN, fontWeight: 600 }}> · ✓ выложен {shortDate(card.published_at)}</span> : null}
    </div>
  );
}

function shortLink(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

const POS_LABEL = ["основной", "запасной 1", "запасной 2"];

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
                          {main ? <CardFacts card={main} /> : null}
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

        <PlanDetails account={account} month={month} weeks={weeks} slots={slots} cards={cards} />
      </div>
    );
  }
);

/** «Подробно по роликам»: one row per planned reel, in date order, with links that stay clickable in the PDF. */
function PlanDetails({
  account,
  month,
  weeks,
  slots,
  cards
}: {
  account: ProjectKey;
  month: string;
  weeks: PlannedWeek[];
  slots: PlanSlots;
  cards: Record<string, PlanCard>;
}) {
  const rows: Array<{ week: PlannedWeek; day: PlannedDay; pos: 0 | 1 | 2; card: PlanCard }> = [];
  for (const week of weeks)
    for (const day of plannerDayOrder)
      for (const pos of [0, 1, 2] as const) {
        const card = cards[slots[slotKey({ account, month, week, day, pos })] || ""];
        if (card) rows.push({ week, day, pos, card });
      }
  if (!rows.length) return null;

  return (
    <div style={{ breakBefore: "page", pageBreakBefore: "always", paddingTop: "2mm" }}>
      <div style={{ fontSize: "16pt", fontWeight: 500, letterSpacing: "-0.03em", marginBottom: "4mm" }}>
        Подробно по роликам <span style={{ color: FAINT, fontWeight: 400 }}>{rows.length}</span>
      </div>
      <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed" }}>
        <thead>
          <tr>
            <th style={{ ...th, width: "24mm" }}>Дата</th>
            <th style={{ ...th, width: "62mm" }}>Ролик</th>
            <th style={{ ...th, width: "38mm" }}>Статус</th>
            <th style={{ ...th, width: "70mm" }}>Ссылки</th>
            <th style={th}>Заметка</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ week, day, pos, card }) => {
            const date = planDate(month, week, day);
            const state = stateName(card);
            const ref = card.ref_url ? cleanRefUrl(card.ref_url) : "";
            return (
              <tr key={`${week}-${day}-${pos}`} style={{ breakInside: "avoid" }}>
                <td style={td}>
                  <div style={{ fontWeight: 600 }}>{date ? `${DAY_RU[day].short} ${shortDateRu(date)}` : ""}</div>
                  <div style={{ color: pos ? SOFT : WINE, fontSize: "7pt" }}>{POS_LABEL[pos]}</div>
                </td>
                <td style={td}>
                  <div style={{ fontWeight: 600 }}>{card.title}</div>
                  <div style={{ color: SOFT }}>{[card.project_name, card.room_zone].filter(Boolean).join(" · ") || "—"}</div>
                </td>
                <td style={td}>
                  <div>
                    {formatName(card)} · <span style={{ color: state.color }}>{state.label}</span>
                  </div>
                  <div style={{ color: card.published_at ? GREEN : FAINT, fontWeight: card.published_at ? 600 : 400 }}>
                    {card.published_at ? `✓ выложен ${shortDate(card.published_at)}` : "не выложен"}
                  </div>
                </td>
                <td style={{ ...td, wordBreak: "break-all" }}>
                  {card.link ? (
                    <div>
                      <span style={{ color: FAINT }}>Dropbox: </span>
                      <a href={card.link} style={{ color: INK }}>
                        {shortLink(card.link).slice(0, 60)}
                      </a>
                    </div>
                  ) : null}
                  {ref ? (
                    <div>
                      <span style={{ color: FAINT }}>REF: </span>
                      <a href={ref} style={{ color: INK }}>
                        {shortLink(ref)}
                      </a>
                    </div>
                  ) : null}
                  {!card.link && !ref ? <span style={{ color: FAINT }}>—</span> : null}
                </td>
                <td style={{ ...td, color: SOFT, whiteSpace: "pre-wrap" }}>{card.notes || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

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
