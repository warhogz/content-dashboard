"use client";

import { memo, useState, type CSSProperties, type ReactNode } from "react";
import { AlertCircle, CalendarClock, Globe, Instagram, Link2 } from "lucide-react";
import { CoverMesh } from "@/components/blogger-card";
import { Dot, LinkButton, RoundArrow, Sheet, Tag, Thumb } from "@/components/section-kit";
import { useCountUp } from "@/components/use-count-up";
import { audienceUnit, deadlineToneColor, formatAudience, getOfferDeadline, hostLabel, mediaStatusColorMap, splitLines } from "@/lib/media";
import { MediaOutletRow } from "@/lib/types";

type LinkAction = { key: string; href: string; label: string; icon: typeof Instagram };

function outletLinks(outlet: MediaOutletRow): LinkAction[] {
  return [
    outlet.instagram_url ? { key: "instagram", href: outlet.instagram_url, label: "Instagram", icon: Instagram } : null,
    outlet.website_url ? { key: "website", href: outlet.website_url, label: "Сайт", icon: Globe } : null,
    outlet.extra_url ? { key: "extra", href: outlet.extra_url, label: hostLabel(outlet.extra_url), icon: Link2 } : null
  ].filter((action): action is LinkAction => Boolean(action));
}

function OutletLogo({ outlet, className }: { outlet: MediaOutletRow; className: string }) {
  return (
    <Thumb
      src={outlet.logo_url}
      alt={outlet.name}
      className={`shrink-0 ${className}`}
      fallback={<span className="display grid h-full w-full place-items-center bg-[linear-gradient(135deg,#f4dfe4,#f8ebe1)] text-[28px] text-[var(--wine)]">{outlet.name.slice(0, 1).toUpperCase()}</span>}
    />
  );
}

function StatusTag({ outlet }: { outlet: MediaOutletRow }) {
  if (!outlet.status) return null;
  return <Tag color={mediaStatusColorMap[outlet.status_color] || mediaStatusColorMap.gray}>{outlet.status}</Tag>;
}

function Deadline({ outlet }: { outlet: MediaOutletRow }) {
  const deadline = getOfferDeadline(outlet.offer_until);
  if (!deadline) return null;
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/70 px-2.5 text-[12px] font-medium shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)]" style={{ color: deadlineToneColor[deadline.tone] }}>
      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
      {deadline.label}
    </span>
  );
}

function metaLine(outlet: MediaOutletRow) {
  return [outlet.region, outlet.founded_year ? `с ${outlet.founded_year}` : null, outlet.languages].filter(Boolean).join(" · ");
}

function AudienceNumber({ value }: { value: number }) {
  const shown = useCountUp(value, { duration: 1100 });
  return <>{formatAudience(shown) || "0"}</>;
}

export const MediaOutletCard = memo(function MediaOutletCard({
  outlet,
  interactive = true,
  footer,
  index = 0
}: {
  outlet: MediaOutletRow;
  interactive?: boolean;
  footer?: ReactNode;
  index?: number;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const formats = splitLines(outlet.formats);
  const links = outletLinks(outlet);
  const meta = metaLine(outlet);
  const statusColor = mediaStatusColorMap[outlet.status_color] || mediaStatusColorMap.gray;

  return (
    <>
      <article
        className={`rv panel group flex h-full flex-col overflow-hidden rounded-[28px] p-1.5 ${interactive ? "panel-hover" : ""}`}
        style={{ "--i": Math.min(index, 12) + 8 } as CSSProperties}
      >
        <CoverMesh color={statusColor} image={outlet.logo_url} className="h-[104px] rounded-[23px] sm:h-[116px]">
          <div className="absolute inset-x-2.5 top-2.5 flex items-start gap-2">
            {outlet.status ? (
              <span className="frost inline-flex h-7 min-w-0 max-w-[calc(100%-52px)] items-center gap-2 rounded-full px-3 text-[12px] font-medium text-[var(--ink)]">
                <Dot color={statusColor} size={6} />
                <span className="truncate">{outlet.status}</span>
              </span>
            ) : null}
            <RoundArrow label="Подробнее" onClick={() => interactive && setDetailsOpen(true)} className={`ml-auto h-10 w-10 bg-white/80 ${interactive ? "" : "pointer-events-none opacity-60"}`} />
          </div>
        </CoverMesh>

        <div className="relative flex flex-1 flex-col px-2.5 pb-2.5 sm:px-3.5 sm:pb-3.5">
          <OutletLogo outlet={outlet} className="-mt-9 h-[72px] w-[72px] rounded-[22px] bg-white shadow-[0_0_0_4px_#fff,0_10px_24px_-10px_rgba(18,17,19,.45)]" />

          <div className="mt-3 min-w-0">
            <div className="line-clamp-2 text-[18px] font-medium leading-[1.2] tracking-[-0.02em] text-[var(--ink)]">{outlet.name}</div>
            {meta ? <div className="mt-1 line-clamp-1 text-[13px] text-[var(--ink-soft)]">{meta}</div> : null}
          </div>

          {outlet.offer_until ? (
            <div className="mt-3">
              <Deadline outlet={outlet} />
            </div>
          ) : null}

          <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-4">
            <div>
              <div className="num whitespace-nowrap text-[48px] text-[var(--ink)] sm:text-[52px]">{outlet.audience ? <AudienceNumber value={outlet.audience} /> : "—"}</div>
              <div className="mt-2 whitespace-nowrap text-[12px] text-[var(--ink-soft)]">{outlet.audience ? audienceUnit(outlet.audience_type) : "аудитория не указана"}</div>
            </div>
            <div className="min-w-0 text-right">
              <div className="text-[19px] font-medium leading-tight tracking-[-0.03em] text-[var(--ink)] [overflow-wrap:anywhere] sm:text-[20px]">{outlet.price || "По запросу"}</div>
              <div className="mt-1 line-clamp-2 text-[12px] leading-4 text-[var(--ink-soft)]">{outlet.price_note || "цена"}</div>
            </div>
          </div>

          {outlet.price_alt ? (
            <div className="mt-3 rounded-[14px] bg-[linear-gradient(135deg,rgba(110,38,57,.06),rgba(196,107,127,.1))] px-3.5 py-2.5 text-[13px] leading-5 text-[var(--ink-soft)]">
              При условиях: <span className="font-medium text-[var(--wine)]">{outlet.price_alt}</span>
              {outlet.price_alt_note ? <span className="text-[var(--ink-faint)]"> · {outlet.price_alt_note}</span> : null}
            </div>
          ) : null}

          {formats.length ? (
            <ul className="mt-4 space-y-1.5 text-[13px] leading-5 text-[var(--ink-soft)]">
              {formats.slice(0, 2).map((line) => (
                <li key={line} className="flex gap-2.5">
                  <span className="mt-[7px] h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--wine-3,#c46b7f)]" />
                  <span className="line-clamp-2">{line}</span>
                </li>
              ))}
              {formats.length > 2 ? <li className="pl-[15px] text-[12px] text-[var(--ink-faint)]">и ещё {formats.length - 2}</li> : null}
            </ul>
          ) : null}

          {outlet.open_questions ? (
            <div className="mt-3 flex gap-2 rounded-[14px] bg-[rgba(168,58,58,.07)] px-3 py-2 text-[13px] leading-5 text-[#a83a3a]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="line-clamp-2">{outlet.open_questions}</span>
            </div>
          ) : null}

          <div className="min-h-4 flex-1" />

          {links.length ? (
            <div className="mt-4 flex gap-2">
              {links.slice(0, 2).map((action) => (
                <LinkButton key={action.key} href={action.href} className="h-11 flex-1">
                  <action.icon className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                  <span className="truncate">{action.label}</span>
                </LinkButton>
              ))}
            </div>
          ) : null}

          {footer ? <div className="mt-3 flex gap-2 border-t border-[var(--hair)] pt-3">{footer}</div> : null}
        </div>
      </article>

      {interactive ? <MediaOutletDetails open={detailsOpen} outlet={outlet} onClose={() => setDetailsOpen(false)} /> : null}
    </>
  );
});

function DetailBlock({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[22px] bg-white/75 px-4 py-4 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] sm:px-5 ${className || ""}`}>
      <div className="mb-2 text-[12px] text-[var(--ink-soft)]">{title}</div>
      <div className="text-[14px] leading-6 text-[var(--ink)]">{children}</div>
    </section>
  );
}

export function MediaOutletDetails({ outlet, onClose, open = true }: { outlet: MediaOutletRow; onClose: () => void; open?: boolean }) {
  const audience = formatAudience(outlet.audience);
  const deadline = getOfferDeadline(outlet.offer_until);
  const formats = splitLines(outlet.formats);
  const links = outletLinks(outlet);
  const meta = metaLine(outlet);

  return (
    <Sheet open={open} onClose={onClose} size="md" title={outlet.name} subtitle={meta || undefined}>
      <div className="space-y-3">
        <div className="flex items-center gap-4">
          <OutletLogo outlet={outlet} className="h-16 w-16 rounded-[20px] bg-white shadow-[var(--shadow-1)]" />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <StatusTag outlet={outlet} />
            <Deadline outlet={outlet} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <DetailBlock title="Стоимость">
            <div className="display text-[30px] [overflow-wrap:anywhere] sm:text-[32px]">{outlet.price || "По запросу"}</div>
            {outlet.price_note ? <div className="mt-1.5 text-[var(--ink-soft)]">{outlet.price_note}</div> : null}
            {outlet.price_alt ? (
              <div className="mt-3">
                <span className="text-[var(--ink-soft)]">При условиях: </span>
                <span className="font-bold">{outlet.price_alt}</span>
                {outlet.price_alt_note ? <div className="text-[var(--ink-soft)]">{outlet.price_alt_note}</div> : null}
              </div>
            ) : null}
          </DetailBlock>

          <DetailBlock title="Аудитория">
            <div className="flex items-baseline gap-2">
              <span className="num text-[48px] sm:text-[52px]">{audience || "—"}</span>
              {audience ? <span className="text-[var(--ink-soft)]">{audienceUnit(outlet.audience_type)}</span> : null}
            </div>
            {outlet.audience_note ? <div className="mt-1.5 text-[var(--ink-soft)]">{outlet.audience_note}</div> : null}
          </DetailBlock>
        </div>

        {formats.length ? (
          <DetailBlock title="Что входит">
            <ul className="space-y-1.5">
              {formats.map((line) => (
                <li key={line} className="flex gap-2.5">
                  <span className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--wine-3,#c46b7f)]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </DetailBlock>
        ) : null}

        {outlet.payment_terms || deadline ? (
          <DetailBlock title="Условия">
            {outlet.payment_terms ? <p>{outlet.payment_terms}</p> : null}
            {deadline ? (
              <p className="mt-1 text-[var(--ink-soft)]">
                Предложение действует до {deadline.dateLabel}
                {deadline.tone === "expired" ? " — срок истёк" : ""}
              </p>
            ) : null}
          </DetailBlock>
        ) : null}

        {outlet.open_questions ? (
          <DetailBlock title="Нужно уточнить">
            <p className="text-[#a83a3a]">{outlet.open_questions}</p>
          </DetailBlock>
        ) : null}

        {outlet.notes ? (
          <DetailBlock title="Заметки">
            <p className="whitespace-pre-line">{outlet.notes}</p>
          </DetailBlock>
        ) : null}

        {links.length ? (
          <div className="grid gap-2 pt-1 sm:grid-cols-3">
            {links.map((action) => (
              <LinkButton key={action.key} href={action.href} className="h-12">
                <action.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{action.label}</span>
              </LinkButton>
            ))}
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
