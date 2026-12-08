"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { calendarDay } from "@/lib/time";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileDown } from "lucide-react";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { CAROUSEL_LINKS, CAROUSEL_SLUG, daysInStatus, flagMeta, formatCarouselNumber, formatShortDate, plural, slidesLabel } from "@/lib/carousels";
import type { CarouselRow, CarouselStatusRow, ProjectKey } from "@/lib/types";

const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <div className="text-[9pt] text-[#8a8587]">{label}</div>
      <div className="mt-[1mm] break-words text-[10.5pt] font-medium leading-snug">{value}</div>
    </div>
  );
}

// A4 sheets with the picked carousels: cover, status, marks, facts, notes, links and the all-slides picture.
// Opens the print dialog, where "Save as PDF" makes the file (on a phone: Share → Save to Files).
export function CarouselsPrint({ carousels, statuses, account }: { carousels: CarouselRow[]; statuses: CarouselStatusRow[]; account: ProjectKey }) {
  const router = useRouter();
  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses]);
  const [ready, setReady] = useState(false);
  const printed = useRef(false);
  const [now] = useState(() => new Date());

  // Wait for the pictures, then open the print dialog once.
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
    if (!ready || printed.current || !carousels.length) return;
    printed.current = true;
    const timer = window.setTimeout(() => window.print(), 350);
    return () => window.clearTimeout(timer);
  }, [ready, carousels.length]);

  const today = calendarDay(now);
  const dateLabel = today ? `${today.day} ${MONTHS_GEN[today.month]} ${today.year}` : "";
  const published = carousels.filter((carousel) => statusById.get(carousel.status_id)?.slug === CAROUSEL_SLUG.published).length;
  const slidesTotal = carousels.reduce((sum, carousel) => sum + (carousel.slides_count || 0), 0);

  return (
    <main className="print-doc min-h-screen pb-16 pt-3">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        @media print {
          html, body { background: #fff !important; }
          .print-doc { padding: 0 !important; }
          .sheet { box-shadow: none !important; margin: 0 !important; border-radius: 0 !important; }
        }
        .sheet { width: 210mm; min-height: 297mm; padding: 14mm 14mm 12mm; background: #fff; color: #121113; }
        .car-row { break-inside: avoid; page-break-inside: avoid; }
        /* On a phone screen the A4 sheet fills the width instead of scrolling sideways. Print keeps A4. */
        @media screen and (max-width: 869px) {
          .sheet { width: 100%; min-height: 0; padding: 20px 18px 18px; }
          .sheet-head { flex-direction: column; align-items: flex-start; }
          .sheet-head h1 { font-size: 28px; }
          .car-cover { width: 34%; height: auto; aspect-ratio: 4 / 5; }
        }
      `}</style>

      <div className="no-print sticky top-3 z-40 mx-auto mb-6 flex w-[min(210mm,calc(100%-24px))] items-center gap-2 rounded-full p-1.5 glass noise">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/carousels"))}
          className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-medium hover:bg-white/70"
        >
          <ArrowLeft className="h-4 w-4" /> Назад
        </button>
        <span className="ml-auto hidden text-[13px] text-[var(--ink-soft)] sm:block">
          {carousels.length} {plural(carousels.length, "карусель", "карусели", "каруселей")} · {ready ? "готово" : "загружаю обложки…"}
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
              Подборка каруселей
              <span className="block font-normal text-[#8f3a50]">
                {ACCOUNT_LABEL[account]} · {dateLabel}
              </span>
            </h1>
          </div>
          <div className="flex shrink-0 gap-[6mm] text-right">
            <div>
              <div className="text-[30pt] font-light leading-none tracking-[-0.05em]">{carousels.length}</div>
              <div className="mt-[1mm] text-[9pt] text-[#8a8587]">{plural(carousels.length, "карусель", "карусели", "каруселей")}</div>
            </div>
            {slidesTotal ? (
              <div>
                <div className="text-[30pt] font-light leading-none tracking-[-0.05em]">{slidesTotal}</div>
                <div className="mt-[1mm] text-[9pt] text-[#8a8587]">{plural(slidesTotal, "слайд", "слайда", "слайдов")}</div>
              </div>
            ) : null}
            <div>
              <div className="text-[30pt] font-light leading-none tracking-[-0.05em] text-[#8f3a50]">{published}</div>
              <div className="mt-[1mm] text-[9pt] text-[#8a8587]">опубликовано</div>
            </div>
          </div>
        </header>

        {carousels.length ? null : <p className="mt-[10mm] text-[12pt] text-[#8a8587]">Карусели не найдены. Вернись назад и выбери их ещё раз.</p>}

        {carousels.map((carousel) => {
          const status = statusById.get(carousel.status_id);
          const cover = carousel.cover_url ? resolveCardPreviewUrl(carousel.cover_url) : null;
          const preview = carousel.preview_url ? resolveCardPreviewUrl(carousel.preview_url) : null;
          const links = CAROUSEL_LINKS.filter((link) => carousel[link.key]);
          const isPublished = status?.slug === CAROUSEL_SLUG.published;
          return (
            <section key={carousel.id} className="car-row border-b border-[#efebe7] py-[6mm] last:border-b-0">
              <div className="flex gap-[7mm]">
                <div className="car-cover relative h-[76mm] w-[61mm] shrink-0 overflow-hidden rounded-[4mm] bg-[#ece8e4]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : null}
                  <span className="absolute left-[2.5mm] top-[2.5mm] rounded-full bg-white/90 px-[2.5mm] py-[0.8mm] text-[8pt] font-semibold tabular-nums">№ {formatCarouselNumber(carousel.number)}</span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-wrap items-center gap-[2mm] text-[8.5pt] font-medium">
                    <span className="inline-flex items-center gap-[1.5mm] rounded-full bg-[#f4f1ee] px-[2.5mm] py-[1mm]">
                      <span className="h-[2mm] w-[2mm] rounded-full" style={{ background: status?.color || "#a6a2a3" }} />
                      {status?.title || "Без статуса"}
                    </span>
                    {isPublished && carousel.published_at ? <span className="rounded-full bg-[#8f3a50] px-[2.5mm] py-[1mm] text-white">Вышла {formatShortDate(carousel.published_at)}</span> : null}
                    {carousel.flags.map((flag) =>
                      flag === "urgent" ? (
                        <span key={flag} className="rounded-full bg-[#d4434a] px-[2.5mm] py-[1mm] text-white">
                          срочно
                        </span>
                      ) : (
                        <span key={flag} className="inline-flex items-center gap-[1.2mm] rounded-full bg-[#fbf1e4] px-[2.5mm] py-[1mm] text-[#8a5a14]">
                          <span className="h-[1.6mm] w-[1.6mm] rounded-full" style={{ background: flagMeta(flag).color }} />
                          {flagMeta(flag).label}
                        </span>
                      )
                    )}
                  </div>
                  <h2 className="mt-[3mm] text-[19pt] font-medium leading-[1.05] tracking-[-0.035em]">
                    <span className="mr-[2.5mm] font-light tabular-nums text-[#8a8587]">{formatCarouselNumber(carousel.number)}</span>
                    {carousel.title}
                  </h2>
                  {carousel.project ? <p className="mt-[1mm] text-[10pt] text-[#6d6a6c]">{carousel.project}</p> : null}

                  <div className="mt-[4mm] grid grid-cols-3 gap-x-[5mm] gap-y-[3mm]">
                    <Fact label="Слайды" value={slidesLabel(carousel)} />
                    <Fact label="Аккаунт" value={ACCOUNT_LABEL[carousel.project_key || "main"]} />
                    <Fact label="В статусе" value={`${daysInStatus(carousel, now)} дн.`} />
                    <Fact label="Дизайн" value={carousel.designer} />
                    <Fact label="Тексты" value={carousel.copywriter} />
                    <Fact label="Создана" value={formatShortDate(carousel.created_on)} />
                    <Fact label="Стала «Готово»" value={formatShortDate(carousel.ready_at)} />
                    <Fact label="План публикации" value={formatShortDate(carousel.publish_on)} />
                    <Fact label="Опубликована" value={formatShortDate(carousel.published_at)} />
                  </div>

                  {carousel.notes ? <p className="mt-[4mm] line-clamp-4 whitespace-pre-wrap text-[9.5pt] leading-[1.45] text-[#3d3a3c]">{carousel.notes}</p> : null}

                  {links.length ? (
                    <div className="mt-auto space-y-[1.2mm] pt-[4mm] text-[8.5pt]">
                      {links.map((link) => (
                        <div key={link.key} className="truncate">
                          <span className="text-[#8a8587]">{link.short} · </span>
                          <a href={carousel[link.key] || ""} className="text-[#121113] underline decoration-[#d8d2cd] underline-offset-2">
                            {carousel[link.key]}
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              {preview ? (
                <div className="mt-[4mm] overflow-hidden rounded-[4mm] bg-[#f4f1ee] p-[2mm]">
                  <div className="px-[1mm] pb-[1.5mm] text-[8pt] text-[#8a8587]">Все слайды</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="" className="max-h-[70mm] w-full rounded-[2.5mm] object-contain" />
                </div>
              ) : null}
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
