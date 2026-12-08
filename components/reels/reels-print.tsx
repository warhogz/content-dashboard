"use client";

import { calendarDay } from "@/lib/time";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileDown } from "lucide-react";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { cleanRefUrl, reelState, reelStateMeta, shortDate, stateDate } from "@/lib/reels";
import { plural } from "@/lib/carousels";
import type { CardTypeRow, ContentCard, ProjectKey, StatusRow } from "@/lib/types";

const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <div className="text-[9pt] text-[#8a8587]">{label}</div>
      <div className="mt-[1mm] truncate text-[10.5pt] font-medium">{value}</div>
    </div>
  );
}

// A4 sheets with the picked reels: cover, title, facts, links and notes. Opens the print dialog,
// where "Save as PDF" makes the file (on a phone: Share → Save to Files).
export function ReelsPrint({ cards, statuses, types, account }: { cards: ContentCard[]; statuses: StatusRow[]; types: CardTypeRow[]; account: ProjectKey }) {
  const router = useRouter();
  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses]);
  const typeById = useMemo(() => new Map(types.map((type) => [type.id, type])), [types]);
  const [ready, setReady] = useState(false);
  const printed = useRef(false);
  const [now] = useState(() => new Date());

  // Wait for the covers, then open the print dialog once.
  useEffect(() => {
    const images = Array.from(document.querySelectorAll<HTMLImageElement>(".print-doc img"));
    let left = images.filter((img) => !img.complete).length;
    const done = () => setReady(true);
    if (!left) return done();
    const onOne = () => {
      left -= 1;
      if (left <= 0) done();
    };
    images.forEach((img) => {
      if (!img.complete) {
        img.addEventListener("load", onOne, { once: true });
        img.addEventListener("error", onOne, { once: true });
      }
    });
    const timer = window.setTimeout(done, 6000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || printed.current || !cards.length) return;
    printed.current = true;
    const timer = window.setTimeout(() => window.print(), 350);
    return () => window.clearTimeout(timer);
  }, [ready, cards.length]);

  const today = calendarDay(now);
  const dateLabel = today ? `${today.day} ${MONTHS_GEN[today.month]} ${today.year}` : "";
  const published = cards.filter((card) => card.published_at).length;

  return (
    <main className="print-doc min-h-screen pb-16">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        @media print {
          html, body { background: #fff !important; }
          .print-doc { padding: 0 !important; }
          .sheet { box-shadow: none !important; margin: 0 !important; border-radius: 0 !important; }
        }
        .sheet { width: 210mm; min-height: 297mm; padding: 14mm 14mm 12mm; background: #fff; color: #121113; }
        .reel-row { break-inside: avoid; page-break-inside: avoid; }
        /* On a phone screen the A4 sheet fills the width instead of scrolling sideways. Print keeps A4. */
        @media screen and (max-width: 869px) {
          .sheet { width: 100%; min-height: 0; padding: 20px 16px 18px; }
          .sheet-head { flex-direction: column; align-items: flex-start; gap: 16px; }
          .sheet-head h1 { font-size: 28px; }
          .reel-cover { width: 34%; height: auto; aspect-ratio: 4 / 5; }
          .reel-row { gap: 14px; }
        }
      `}</style>

      <div className="no-print sticky top-3 z-40 mx-auto mb-6 flex w-[min(210mm,calc(100%-24px))] items-center gap-2 rounded-full p-1.5 glass noise">
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-medium hover:bg-white/70">
          <ArrowLeft className="h-4 w-4" /> Назад
        </button>
        <span className="ml-auto hidden text-[13px] text-[var(--ink-soft)] sm:block">
          {cards.length} {plural(cards.length, "ролик", "ролика", "роликов")} · {ready ? "готово" : "загружаю обложки…"}
        </span>
        <button type="button" onClick={() => window.print()} className="wine ml-auto inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-medium sm:ml-2">
          <FileDown className="h-4 w-4" /> Сохранить PDF
        </button>
      </div>

      <div className="sheet mx-auto shadow-[var(--shadow-2)] sm:rounded-[6mm]">
        <header className="sheet-head flex items-end justify-between gap-6 border-b border-[#e7e3df] pb-[7mm]">
          <div>
            <div className="text-[9pt] font-semibold tracking-[.24em]">NOBÉL</div>
            <h1 className="mt-[5mm] text-[30pt] font-medium leading-[.95] tracking-[-0.045em]">
              Подборка рилс
              <span className="block font-normal text-[#8f3a50]">{ACCOUNT_LABEL[account]} · {dateLabel}</span>
            </h1>
          </div>
          <div className="flex shrink-0 gap-[6mm] text-right">
            <div>
              <div className="text-[30pt] font-light leading-none tracking-[-0.05em]">{cards.length}</div>
              <div className="mt-[1mm] text-[9pt] text-[#8a8587]">{plural(cards.length, "ролик", "ролика", "роликов")}</div>
            </div>
            <div>
              <div className="text-[30pt] font-light leading-none tracking-[-0.05em] text-[#8f3a50]">{published}</div>
              <div className="mt-[1mm] text-[9pt] text-[#8a8587]">выложено</div>
            </div>
          </div>
        </header>

        {cards.length ? null : <p className="mt-[10mm] text-[12pt] text-[#8a8587]">Ролики не найдены. Вернись назад и выбери их ещё раз.</p>}

        {cards.map((card, index) => {
          const state = reelState(card, statusById);
          const meta = reelStateMeta(state);
          const cover = card.thumbnail_url ? resolveCardPreviewUrl(card.thumbnail_url, { variant: "canvas-512" }) : null;
          const ref = card.ref_url ? cleanRefUrl(card.ref_url) : "";
          return (
            <section key={card.id} className="reel-row flex gap-[7mm] border-b border-[#efebe7] py-[6mm] last:border-b-0">
              <div className="reel-cover relative h-[76mm] w-[61mm] shrink-0 overflow-hidden rounded-[4mm] bg-[#ece8e4]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : null}
                <span className="absolute left-[2.5mm] top-[2.5mm] rounded-full bg-white/90 px-[2.5mm] py-[0.8mm] text-[8pt] font-semibold">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center gap-[2mm] text-[8.5pt] font-medium">
                  <span className="inline-flex items-center gap-[1.5mm] rounded-full bg-[#f4f1ee] px-[2.5mm] py-[1mm]">
                    <span className="h-[2mm] w-[2mm] rounded-full" style={{ background: meta.color }} />
                    {meta.label}
                  </span>
                  {card.published_at ? (
                    <span className={state === "trial" ? "rounded-full bg-[#de8a45] px-[2.5mm] py-[1mm] text-white" : "rounded-full bg-[#8f3a50] px-[2.5mm] py-[1mm] text-white"}>
                      {state === "trial" ? "Выложен пробно" : "Опубликован"} {shortDate(card.published_at)}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#f4f1ee] px-[2.5mm] py-[1mm] text-[#6d6a6c]">Не выложен</span>
                  )}
                </div>
                <h2 className="mt-[3mm] text-[19pt] font-medium leading-[1.05] tracking-[-0.035em]">{card.title}</h2>
                {card.subtitle ? <p className="mt-[1mm] text-[10pt] text-[#6d6a6c]">{card.subtitle}</p> : null}

                <div className="mt-[4mm] grid grid-cols-3 gap-x-[5mm] gap-y-[3mm]">
                  <Fact label="Проект" value={card.project_name} />
                  <Fact label="Зона" value={card.room_zone} />
                  <Fact label="Формат" value={typeById.get(card.type_id)?.title} />
                  <Fact label="Аккаунт" value={ACCOUNT_LABEL[card.project_key || "main"]} />
                  <Fact label="Добавлен" value={shortDate(card.created_at)} />
                  <Fact label={state === "trash" ? "В корзине с" : "В статусе с"} value={shortDate(stateDate(card))} />
                </div>

                {card.notes ? <p className="mt-[4mm] line-clamp-4 whitespace-pre-wrap text-[9.5pt] leading-[1.45] text-[#3d3a3c]">{card.notes}</p> : null}

                <div className="mt-auto space-y-[1.2mm] pt-[4mm] text-[8.5pt]">
                  {card.link ? (
                    <div className="truncate">
                      <span className="text-[#8a8587]">Dropbox · </span>
                      <a href={card.link} className="text-[#121113] underline decoration-[#d8d2cd] underline-offset-2">{card.link}</a>
                    </div>
                  ) : null}
                  {ref ? (
                    <div className="truncate">
                      <span className="text-[#8a8587]">REF · </span>
                      <a href={ref} className="text-[#8f3a50] underline decoration-[#e3c4cc] underline-offset-2">{ref}</a>
                    </div>
                  ) : null}
                </div>
              </div>
            </section>
          );
        })}

        <footer className="mt-[4mm] flex justify-between border-t border-[#e7e3df] pt-[3mm] text-[8pt] text-[#a6a2a3]">
          <span>NOBÉL Content</span>
          <span>{dateLabel}</span>
        </footer>
      </div>
    </main>
  );
}
