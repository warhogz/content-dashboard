"use client";

import { ArrowLeftRight, ArrowUpRight, X } from "lucide-react";
import { DropboxButton, KindPill, PlanCover, PlanSheet, cardLink } from "@/components/plan/plan-ui";
import { formatName, stateName } from "@/components/plan/plan-print";
import type { PlanCard } from "@/lib/plan/board";
import { cleanRefUrl, shortDate } from "@/lib/reels";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 border-b border-[var(--hair)] py-2.5 text-[14px] last:border-b-0">
      <span className="w-[88px] shrink-0 text-[13px] text-[var(--ink-soft)]">{label}</span>
      <span className="min-w-0 flex-1 text-[var(--ink)]">{children}</span>
    </div>
  );
}

/**
 * «Раскрыть»: the card of what stands in a plan slot, to look at without changing the plan.
 * Shows the big cover, what it is, its state and links; «Заменить» and «Убрать» are here too.
 */
export function PlanCardView({
  card,
  place,
  onClose,
  onReplace,
  onRemove
}: {
  card: PlanCard | null;
  /** «Вт, 15 дек · главный» */
  place: string | null;
  onClose: () => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const link = cardLink(card);
  const ref = card?.ref_url ? cleanRefUrl(card.ref_url) : "";
  const state = card ? stateName(card) : null;
  const meta = card ? [card.project_name, card.room_zone].filter(Boolean).join(" · ") : "";

  return (
    <PlanSheet open={Boolean(card)} onClose={onClose} title={card?.title ?? ""} subtitle={place} wide>
      {card ? (
        <div className="px-5 pb-6 md:px-6">
          <div className="relative mx-auto w-full max-w-[300px] md:max-w-[340px]">
            <PlanCover card={card} eager className="aspect-[4/5] w-full rounded-[26px] shadow-[var(--shadow-2)]" />
            <span className="absolute left-3 top-3 flex flex-col items-start gap-1">
              <KindPill card={card} />
            </span>
          </div>

          {link || ref ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {link ? <DropboxButton link={link} size="md" /> : null}
              {ref ? (
                <a href={ref} target="_blank" rel="noopener noreferrer" className="chip h-10 px-4" title="Открыть REF (новая вкладка)">
                  REF <ArrowUpRight className="h-4 w-4" />
                </a>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 rounded-[20px] bg-white/70 px-4 py-1 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)]">
            <Fact label="Формат">{formatName(card)}</Fact>
            {state ? (
              <Fact label="Статус">
                <span style={{ color: state.color }}>{state.label}</span>
                {card.published_at ? <span className="text-[#2f7d4f]"> · ✓ выложен {shortDate(card.published_at)}</span> : null}
              </Fact>
            ) : null}
            {meta ? <Fact label="Проект">{meta}</Fact> : null}
            {card.notes ? (
              <Fact label="Заметка">
                <span className="whitespace-pre-line">{card.notes}</span>
              </Fact>
            ) : null}
          </div>

          <div className="mt-4 flex gap-2">
            <button type="button" onClick={onReplace} className="chip h-11 flex-1 justify-center" data-active="true">
              <ArrowLeftRight className="h-4 w-4" /> Заменить
            </button>
            <button type="button" onClick={onRemove} className="chip h-11 flex-1 justify-center bg-[rgba(18,17,19,.05)]">
              <X className="h-4 w-4" /> Убрать из плана
            </button>
          </div>
        </div>
      ) : null}
    </PlanSheet>
  );
}
