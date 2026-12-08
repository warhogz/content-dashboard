"use client";

import { memo, useState, type ReactNode } from "react";
import { AlertCircle, CalendarClock, Globe, Instagram, Link2, Users } from "lucide-react";
import { LinkButton, RoundArrow, Sheet, Tag, Thumb } from "@/components/section-kit";
import { audienceUnit, deadlineToneColor, formatAudience, formatAudienceWithUnit, getOfferDeadline, hostLabel, mediaStatusColorMap, splitLines } from "@/lib/media";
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
      fallback={<span className="text-[20px] font-semibold text-[var(--ink-soft)]">{outlet.name.slice(0, 1).toUpperCase()}</span>}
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
    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: deadlineToneColor[deadline.tone] }}>
      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
      {deadline.label}
    </span>
  );
}

function metaLine(outlet: MediaOutletRow) {
  return [outlet.region, outlet.founded_year ? `с ${outlet.founded_year}` : null, outlet.languages].filter(Boolean).join(" · ");
}

export const MediaOutletCard = memo(function MediaOutletCard({ outlet, interactive = true, footer }: { outlet: MediaOutletRow; interactive?: boolean; footer?: ReactNode }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const audience = formatAudienceWithUnit(outlet);
  const formats = splitLines(outlet.formats);
  const links = outletLinks(outlet);
  const meta = metaLine(outlet);

  return (
    <>
      <article className="panel flex h-full flex-col rounded-[28px] p-4 sm:p-5">
        <div className="flex items-start gap-3.5">
          <OutletLogo outlet={outlet} className="h-12 w-12 rounded-[14px]" />
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-[16px] font-bold leading-snug text-[var(--ink)]">{outlet.name}</div>
            {meta ? <div className="mt-0.5 truncate text-[13px] text-[var(--ink-soft)]">{meta}</div> : null}
          </div>
          <RoundArrow label="Подробнее" onClick={() => interactive && setDetailsOpen(true)} className={interactive ? "" : "pointer-events-none opacity-50"} />
        </div>

        {outlet.status || outlet.offer_until ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            <StatusTag outlet={outlet} />
            <Deadline outlet={outlet} />
          </div>
        ) : null}

        <div className="mt-4">
          <div className="display text-[30px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink)]">{outlet.price || "По запросу"}</div>
          {outlet.price_note ? <div className="mt-1.5 text-[13px] text-[var(--ink-soft)]">{outlet.price_note}</div> : null}
          {outlet.price_alt ? (
            <div className="mt-2 text-[13px] text-[var(--ink-soft)]">
              При условиях: <span className="font-bold text-[var(--ink)]">{outlet.price_alt}</span>
              {outlet.price_alt_note ? <span className="line-clamp-1 text-[var(--ink-faint)]">{outlet.price_alt_note}</span> : null}
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-[13px] text-[var(--ink-soft)]">
          <Users className="h-3.5 w-3.5 shrink-0" />
          {audience || "Аудитория не указана"}
        </div>

        {formats.length ? (
          <ul className="mt-3 space-y-1 text-[13px] leading-5 text-[var(--ink-soft)]">
            {formats.slice(0, 2).map((line) => (
              <li key={line} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--ink-faint)]" />
                <span className="line-clamp-1">{line}</span>
              </li>
            ))}
            {formats.length > 2 ? <li className="pl-3 text-[12px] text-[var(--ink-faint)]">и ещё {formats.length - 2}</li> : null}
          </ul>
        ) : null}

        {outlet.open_questions ? (
          <div className="mt-3 flex gap-2 rounded-[14px] bg-[rgba(229,72,77,.07)] px-3 py-2 text-[13px] leading-5 text-[#c2363b]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-2">{outlet.open_questions}</span>
          </div>
        ) : null}

        <div className="min-h-5 flex-1" />

        {links.length ? (
          <div className="flex gap-2">
            {links.slice(0, 2).map((action) => (
              <LinkButton key={action.key} href={action.href} className="flex-1">
                <action.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{action.label}</span>
              </LinkButton>
            ))}
          </div>
        ) : null}

        {footer ? <div className="mt-3 flex gap-2 border-t border-[var(--hair)] pt-3">{footer}</div> : null}
      </article>

      {interactive && detailsOpen ? <MediaOutletDetails outlet={outlet} onClose={() => setDetailsOpen(false)} /> : null}
    </>
  );
});

function DetailBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-[var(--hair)] pt-4">
      <div className="eyebrow mb-2">{title}</div>
      <div className="text-[14px] leading-6 text-[var(--ink)]">{children}</div>
    </section>
  );
}

export function MediaOutletDetails({ outlet, onClose }: { outlet: MediaOutletRow; onClose: () => void }) {
  const audience = formatAudience(outlet.audience);
  const deadline = getOfferDeadline(outlet.offer_until);
  const formats = splitLines(outlet.formats);
  const links = outletLinks(outlet);
  const meta = metaLine(outlet);

  return (
    <Sheet open onClose={onClose} size="md" title={outlet.name} subtitle={meta || undefined}>
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          <OutletLogo outlet={outlet} className="h-16 w-16 rounded-[18px]" />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <StatusTag outlet={outlet} />
            <Deadline outlet={outlet} />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <DetailBlock title="Стоимость">
            <div className="display text-[30px] font-semibold leading-none tracking-[-0.04em]">{outlet.price || "По запросу"}</div>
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
              <span className="display text-[30px] font-semibold leading-none tracking-[-0.04em]">{audience || "—"}</span>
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
                  <span className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-[var(--ink-soft)]" />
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
            <p className="text-[#c2363b]">{outlet.open_questions}</p>
          </DetailBlock>
        ) : null}

        {outlet.notes ? (
          <DetailBlock title="Заметки">
            <p className="whitespace-pre-line">{outlet.notes}</p>
          </DetailBlock>
        ) : null}

        {links.length ? (
          <div className="grid gap-2 border-t border-[var(--hair)] pt-4 sm:grid-cols-3">
            {links.map((action) => (
              <LinkButton key={action.key} href={action.href} className="h-11">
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
