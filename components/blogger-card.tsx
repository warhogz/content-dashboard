"use client";

import { memo, type CSSProperties, type ReactNode } from "react";
import { FileText, Instagram, PlayCircle } from "lucide-react";
import { Dot, LinkButton, RoundArrow, Thumb } from "@/components/section-kit";
import { useCountUp } from "@/components/use-count-up";
import { formatAudience, mediaStatusColorMap } from "@/lib/media";
import { BloggerRow } from "@/lib/types";

export function bloggerSubline(blogger: BloggerRow) {
  const followers = formatAudience(blogger.followers);
  return [blogger.username ? `@${blogger.username.replace(/^@/, "")}` : null, followers ? `${followers} подписчиков` : null].filter(Boolean).join(" · ");
}

/** Mesh cover tinted by the status color, with the avatar blurred behind it. */
export function CoverMesh({ color, image, children, className }: { color: string; image?: string | null; children?: ReactNode; className?: string }) {
  return (
    <div
      className={`tile relative overflow-hidden ${className || ""}`}
      style={{
        background: `radial-gradient(120% 140% at 0% 0%, ${color}55 0%, transparent 55%), radial-gradient(90% 120% at 100% 100%, rgba(196,107,127,.38) 0%, transparent 60%), radial-gradient(80% 90% at 85% 10%, rgba(255,226,206,.9) 0%, transparent 60%), linear-gradient(135deg,#f6f1ee,#ece6e3)`
      }}
    >
      {image ? (
        <Thumb src={image} alt="" className="!absolute inset-0 scale-[1.35] bg-transparent opacity-60 blur-2xl saturate-150" />
      ) : null}
      {children}
    </div>
  );
}

function Followers({ value }: { value: number }) {
  const shown = useCountUp(value, { duration: 1100 });
  return <>{formatAudience(shown) || "0"}</>;
}

function BloggerCardBase({ blogger, footer, index = 0 }: { blogger: BloggerRow; footer?: ReactNode; index?: number }) {
  const statusColor = mediaStatusColorMap[blogger.status_color] || mediaStatusColorMap.gray;
  const material = blogger.material_type !== "none" && blogger.material_url ? blogger.material_url : null;
  const handle = blogger.username ? `@${blogger.username.replace(/^@/, "")}` : null;

  return (
    <article
      className="rv panel panel-hover group flex h-full flex-col overflow-hidden rounded-[28px] p-1.5"
      style={{ "--i": Math.min(index, 12) + 8 } as CSSProperties}
    >
      <CoverMesh color={statusColor} image={blogger.avatar_url} className="h-[104px] rounded-[23px] sm:h-[116px]">
        <div className="absolute inset-x-2.5 top-2.5 flex items-start gap-2">
          {blogger.status ? (
            <span className="frost inline-flex h-7 min-w-0 max-w-[calc(100%-52px)] items-center gap-2 rounded-full px-3 text-[12px] font-medium text-[var(--ink)]">
              <Dot color={statusColor} size={6} />
              <span className="truncate">{blogger.status}</span>
            </span>
          ) : null}
          {blogger.instagram_url ? <RoundArrow href={blogger.instagram_url} label="Открыть Instagram" className="ml-auto h-10 w-10 bg-white/80" /> : null}
        </div>
      </CoverMesh>

      <div className="relative flex flex-1 flex-col px-2.5 pb-2.5 sm:px-3.5 sm:pb-3.5">
        <div className="-mt-9 flex items-end gap-3">
          <Thumb
            src={blogger.avatar_url}
            alt={blogger.display_name}
            className="h-[72px] w-[72px] shrink-0 rounded-full shadow-[0_0_0_4px_#fff,0_10px_24px_-10px_rgba(18,17,19,.45)]"
            fallback={<span className="display grid h-full w-full place-items-center bg-[linear-gradient(135deg,#f4dfe4,#f8ebe1)] text-[28px] text-[var(--wine)]">{blogger.display_name.slice(0, 1).toUpperCase()}</span>}
          />
        </div>

        <div className="mt-3 min-w-0">
          <div className="line-clamp-2 text-[18px] font-medium leading-[1.2] tracking-[-0.02em] text-[var(--ink)] sm:line-clamp-1">{blogger.display_name}</div>
          {handle ? (
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-[var(--ink-soft)]">
              <Instagram className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
              <span className="truncate">{handle}</span>
            </div>
          ) : null}
        </div>

        <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-4">
          <div>
            <div className="num whitespace-nowrap text-[48px] text-[var(--ink)] sm:text-[52px]">{blogger.followers ? <Followers value={blogger.followers} /> : "—"}</div>
            <div className="mt-2 text-[12px] text-[var(--ink-soft)]">подписчиков</div>
          </div>
          <div className="min-w-0 text-right">
            <div className="text-[19px] font-medium leading-tight tracking-[-0.03em] text-[var(--ink)] [overflow-wrap:anywhere] sm:text-[20px]">{blogger.price || "По запросу"}</div>
            <div className="mt-1 line-clamp-2 text-[12px] leading-4 text-[var(--ink-soft)]">{blogger.price_description || "цена"}</div>
          </div>
        </div>

        {blogger.notes ? <p className="mt-4 line-clamp-3 rounded-[16px] bg-[rgba(18,17,19,.035)] px-3.5 py-2.5 text-[13px] leading-5 text-[var(--ink-soft)]">{blogger.notes}</p> : null}

        <div className="min-h-4 flex-1" />

        {material ? (
          <LinkButton href={material} className="h-11 w-full">
            {blogger.material_type === "video" ? <PlayCircle className="h-4 w-4" strokeWidth={1.7} /> : <FileText className="h-4 w-4" strokeWidth={1.7} />}
            {blogger.material_type === "video" ? "Смотреть видео" : "Открыть сценарий"}
          </LinkButton>
        ) : null}

        {footer ? <div className="mt-3 flex gap-2 border-t border-[var(--hair)] pt-3">{footer}</div> : null}
      </div>
    </article>
  );
}

export const BloggerCard = memo(BloggerCardBase);
