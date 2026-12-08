"use client";

import { memo, type ReactNode } from "react";
import { FileText, PlayCircle } from "lucide-react";
import { LinkButton, RoundArrow, Tag, Thumb } from "@/components/section-kit";
import { formatAudience, mediaStatusColorMap } from "@/lib/media";
import { BloggerRow } from "@/lib/types";

export function bloggerSubline(blogger: BloggerRow) {
  const followers = formatAudience(blogger.followers);
  return [blogger.username ? `@${blogger.username.replace(/^@/, "")}` : null, followers ? `${followers} подписчиков` : null].filter(Boolean).join(" · ");
}

export const BloggerCard = memo(function BloggerCard({ blogger, footer }: { blogger: BloggerRow; footer?: ReactNode }) {
  const statusColor = mediaStatusColorMap[blogger.status_color] || mediaStatusColorMap.gray;
  const subline = bloggerSubline(blogger);
  const material = blogger.material_type !== "none" && blogger.material_url ? blogger.material_url : null;

  return (
    <article className="panel flex h-full flex-col rounded-[28px] p-4 sm:p-5">
      <div className="flex items-center gap-3.5">
        <Thumb
          src={blogger.avatar_url}
          alt={blogger.display_name}
          className="h-14 w-14 shrink-0 rounded-full"
          fallback={<span className="text-[20px] font-semibold text-[var(--ink-soft)]">{blogger.display_name.slice(0, 1).toUpperCase()}</span>}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-bold text-[var(--ink)]">{blogger.display_name}</div>
          {subline ? <div className="mt-0.5 truncate text-[13px] text-[var(--ink-soft)]">{subline}</div> : null}
        </div>
        {blogger.instagram_url ? <RoundArrow href={blogger.instagram_url} label="Открыть Instagram" /> : null}
      </div>

      {blogger.status ? (
        <Tag color={statusColor} className="mt-4 self-start">
          {blogger.status}
        </Tag>
      ) : null}

      <div className="mt-4">
        <div className="display text-[30px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink)]">{blogger.price || "По запросу"}</div>
        {blogger.price_description ? <div className="mt-1.5 text-[13px] text-[var(--ink-soft)]">{blogger.price_description}</div> : null}
      </div>

      {blogger.notes ? <p className="mt-3 line-clamp-3 text-[13px] leading-5 text-[var(--ink-soft)]">{blogger.notes}</p> : null}

      <div className="min-h-5 flex-1" />

      {material ? (
        <LinkButton href={material} className="w-full">
          {blogger.material_type === "video" ? <PlayCircle className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
          {blogger.material_type === "video" ? "Смотреть видео" : "Открыть сценарий"}
        </LinkButton>
      ) : null}

      {footer ? <div className="mt-3 flex gap-2 border-t border-[var(--hair)] pt-3">{footer}</div> : null}
    </article>
  );
});
