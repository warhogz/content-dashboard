"use client";

import { forwardRef, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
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

export function formatName(card: PlanCard) {
  if (card.kind === "carousel") return card.number != null ? `System Carousel ${String(card.number).padStart(3, "0")}` : "System Carousel";
  if (card.kind === "post") return "Карусель";
  if (card.type_slug === "youtube") return "YouTube";
  if (card.type_slug === "post") return "Пост";
  return "Рилс";
}

export function stateName(card: PlanCard) {
  if (isTrashCard(card)) return { label: "Корзина", color: SOFT };
  if (card.status_slug === "trial") return { label: "Пробный", color: AMBER };
  if (card.status_slug === "not_ready") return { label: "Не готова", color: AMBER };
  return { label: "Готов", color: INK };
}

/**
 * The plan as a PDF (A4 landscape): every week is its own block with a big heading,
 * Monday–Friday side by side. Each reel has buttons that open its Dropbox folder and REF
 * (links stay clickable in the saved PDF). Shown only when printing.
 */
export const PlanPrint = forwardRef<HTMLDivElement, { account: ProjectKey; month: string; slots: PlanSlots; cards: Record<string, PlanCard>; week?: PlannedWeek | null }>(
  function PlanPrint({ account, month, slots, cards, week: onlyWeek = null }, ref) {
    // The whole month, or one week («PDF недели»).
    const weeks = onlyWeek ? [onlyWeek] : visibleWeeks(slots, account, month);
    const stats = onlyWeek ? weekStats(slots, account, month, onlyWeek) : monthStats(slots, account, month);

    return (
      <div
        ref={ref}
        className="print-only"
        style={{ color: INK, fontSize: "8.5pt", lineHeight: 1.3, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
      >
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "8mm", marginBottom: "4mm" }}>
          <div>
            <div style={{ fontSize: "7.5pt", fontWeight: 600, letterSpacing: ".24em", color: WINE }}>NOBÉL · {ACCOUNT_LABEL[account]}</div>
            <div style={{ fontSize: "24pt", fontWeight: 500, letterSpacing: "-0.04em", lineHeight: 1, marginTop: "2mm" }}>
              План публикаций{" "}
              <span style={{ color: FAINT, fontWeight: 400 }}>
                {onlyWeek ? `неделя ${onlyWeek.replace("week_", "")} · ${weekRangeRu(month, onlyWeek)}` : monthTitleRu(month).toLowerCase()}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "2mm" }}>
            <Stat label="запланировано" value={`${stats.planned}/${stats.total}`} dark />
            <Stat label="запасных" value={String(stats.backups)} />
            <Stat label="свободно" value={String(stats.empty)} />
          </div>
        </div>

        {weeks.map((week) => (
          <WeekBlock key={week} account={account} month={month} week={week} slots={slots} cards={cards} />
        ))}

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "3mm", color: FAINT, fontSize: "7pt" }}>
          <span>NOBÉL Content · план {ACCOUNT_LABEL[account]}</span>
          <span>{monthTitleRu(month)}</span>
        </div>
      </div>
    );
  }
);

function weekStats(slots: PlanSlots, account: ProjectKey, month: string, week: PlannedWeek) {
  let planned = 0;
  let backups = 0;
  for (const day of plannerDayOrder) {
    if (slots[slotKey({ account, month, week, day, pos: 0 })]) planned += 1;
    if (slots[slotKey({ account, month, week, day, pos: 1 })]) backups += 1;
    if (slots[slotKey({ account, month, week, day, pos: 2 })]) backups += 1;
  }
  const total = plannerDayOrder.length;
  return { planned, total, backups, empty: total - planned };
}

function WeekBlock({
  account,
  month,
  week,
  slots,
  cards
}: {
  account: ProjectKey;
  month: string;
  week: PlannedWeek;
  slots: PlanSlots;
  cards: Record<string, PlanCard>;
}) {
  const filled = plannerDayOrder.filter((day) => slots[slotKey({ account, month, week, day, pos: 0 })]).length;

  return (
    <section style={{ breakInside: "avoid", pageBreakInside: "avoid", marginTop: "3.5mm" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "4mm", paddingBottom: "1.8mm", borderBottom: `0.4mm solid ${INK}` }}>
        <div style={{ fontSize: "17pt", fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1 }}>Неделя {week.replace("week_", "")}</div>
        <div style={{ fontSize: "12pt", fontWeight: 500, color: WINE, letterSpacing: "-0.02em" }}>{weekRangeRu(month, week)}</div>
        <div style={{ marginLeft: "auto", color: SOFT, fontSize: "8pt" }}>
          {filled} из {plannerDayOrder.length} дней
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${plannerDayOrder.length}, minmax(0, 1fr))`, gap: "3mm", marginTop: "2.5mm" }}>
        {plannerDayOrder.map((day) => (
          <DayCell key={day} account={account} month={month} week={week} day={day} slots={slots} cards={cards} />
        ))}
      </div>
    </section>
  );
}

function DayCell({
  account,
  month,
  week,
  day,
  slots,
  cards
}: {
  account: ProjectKey;
  month: string;
  week: PlannedWeek;
  day: PlannedDay;
  slots: PlanSlots;
  cards: Record<string, PlanCard>;
}) {
  const date = planDate(month, week, day);
  const main = cards[slots[slotKey({ account, month, week, day, pos: 0 })] || ""];
  const alternatives = ([1, 2] as const).map((pos) => cards[slots[slotKey({ account, month, week, day, pos })] || ""]).filter(Boolean);
  const src = coverUrl(main);

  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: "8pt", fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: WINE }}>
        {DAY_RU[day].short}
        {date ? <span style={{ color: SOFT, fontWeight: 500, letterSpacing: 0, textTransform: "none" }}> · {shortDateRu(date)}</span> : null}
      </div>

      <div style={{ display: "flex", gap: "2.5mm", marginTop: "1.5mm" }}>
        {main ? (
          <div style={{ width: "19mm", height: "24mm", flexShrink: 0, background: "#e2dfdb", overflow: "hidden", borderRadius: "2.4mm" }}>
            {src ? <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
          </div>
        ) : (
          <div
            style={{
              width: "19mm",
              height: "24mm",
              flexShrink: 0,
              borderRadius: "2.4mm",
              border: "0.25mm dashed rgba(18,17,19,.22)",
              background: "repeating-linear-gradient(135deg, rgba(18,17,19,.05) 0 1.2mm, transparent 1.2mm 2.4mm)"
            }}
          />
        )}

        <div style={{ minWidth: 0, flex: 1 }}>
          {main ? (
            <>
              <div style={{ fontWeight: 600, fontSize: "9pt", lineHeight: 1.2 }}>{main.title}</div>
              {main.project_name || main.room_zone ? (
                <div style={{ color: SOFT, marginTop: "0.4mm" }}>{[main.project_name, main.room_zone].filter(Boolean).join(" · ")}</div>
              ) : null}
              <Facts card={main} />
              <Buttons card={main} />
            </>
          ) : (
            <div style={{ color: FAINT, fontWeight: 600, marginTop: "1mm" }}>свободно</div>
          )}
        </div>
      </div>

      {alternatives.length ? (
        <div style={{ marginTop: "1.8mm", paddingTop: "1.4mm", borderTop: "0.2mm solid rgba(18,17,19,.12)", fontSize: "7.5pt" }}>
          <div style={{ color: FAINT }}>Запасные</div>
          {alternatives.map((card) => (
            <div key={card.id} style={{ display: "flex", alignItems: "center", gap: "1.5mm", marginTop: "0.8mm", minWidth: 0 }}>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: INK }}>{card.title}</span>
              {card.link ? (
                <a href={card.link} style={{ ...pill, marginLeft: "auto", flexShrink: 0, fontSize: "6.5pt", padding: "0.5mm 2mm" }}>
                  Dropbox ↗
                </a>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Facts({ card }: { card: PlanCard }) {
  const state = stateName(card);
  return (
    <div style={{ fontSize: "7.5pt", color: SOFT, marginTop: "0.6mm" }}>
      {formatName(card)} · <span style={{ color: state.color }}>{state.label}</span>
      {card.published_at ? <span style={{ color: GREEN, fontWeight: 600 }}> · ✓ выложен {shortDate(card.published_at)}</span> : null}
    </div>
  );
}

/** «Dropbox ↗» and «REF ↗» pills: clickable in the saved PDF. */
function Buttons({ card }: { card: PlanCard }) {
  const ref = card.ref_url ? cleanRefUrl(card.ref_url) : "";
  if (!card.link && !ref) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "1.2mm", marginTop: "1.6mm" }}>
      {card.link ? (
        <a href={card.link} style={{ ...pill, background: WINE, color: "#fff" }}>
          Dropbox ↗
        </a>
      ) : null}
      {ref ? (
        <a href={ref} style={pill}>
          REF ↗
        </a>
      ) : null}
    </div>
  );
}

const pill: CSSProperties = {
  display: "inline-block",
  padding: "0.8mm 2.6mm",
  borderRadius: "10mm",
  background: "#f1eeeb",
  color: INK,
  fontSize: "7.5pt",
  fontWeight: 600,
  textDecoration: "none",
  lineHeight: 1.25,
  whiteSpace: "nowrap"
};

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

  /** `title` overrides the file name (e.g. for one week). */
  const print = useCallback(async (title?: string) => {
    flushSync(() => setPrinting(true));
    await waitForImages(ref.current);
    const previousTitle = document.title;
    document.title = title || documentTitle;
    window.print();
    document.title = previousTitle;
  }, [documentTitle]);

  return { ref, printing, print };
}
