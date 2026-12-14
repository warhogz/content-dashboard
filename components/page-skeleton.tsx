"use client";

import type { CSSProperties } from "react";
import { ACCOUNT_LABEL, useAccount } from "@/components/account-context";
import { useMarkLoading } from "@/lib/page-loading";
import { cn } from "@/lib/utils";

type Kind = "reels" | "carousels" | "plan" | "bloggers" | "press";

const TITLE: Record<Kind, string> = { reels: "Рилс", carousels: "Карусели", plan: "План", bloggers: "Блогеры", press: "Пресса" };
const WITH_ACCOUNT: Kind[] = ["reels", "carousels", "plan"];
const TILE = "tile flex min-h-[150px] flex-col justify-between rounded-[24px] p-3.5 sm:min-h-[212px] sm:rounded-[28px] sm:p-5";

const wave = (index: number) => ({ "--w": index }) as CSSProperties;

function Tiles({ colors, className }: { colors: string[]; className: string }) {
  return (
    <div className={cn("mt-6 grid gap-2.5 sm:gap-4", className)}>
      {colors.map((color, index) => (
        <div key={color} className={cn(TILE, color, "skel-tile")} style={wave(index)}>
          <span className="block h-3.5 w-24 rounded-full bg-current opacity-[.14]" />
          <span className="block h-11 w-20 rounded-2xl bg-current opacity-[.12]" />
        </div>
      ))}
    </div>
  );
}

/**
 * The page in outline, shown the moment a section is tapped, while its data is on the way.
 * Same places and colours as the real page, so nothing jumps when it arrives.
 */
export function PageSkeleton({ kind }: { kind: Kind }) {
  useMarkLoading();
  const { account } = useAccount();

  return (
    <main className="page-shell pb-24 pt-6 sm:pt-10" aria-busy="true">
      <section>
        <div className="flex h-5 items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]">
          <span className="dot-live" />
          <span className="skel h-3 w-36 rounded-full" />
        </div>
        <h1 className="display mt-3 text-[38px] sm:mt-4 sm:text-[68px]">
          {TITLE[kind]} {WITH_ACCOUNT.includes(kind) ? ACCOUNT_LABEL[account] : null}
          <span role="status" className="skel-text mt-1 block text-[26px] font-normal tracking-[-0.035em] sm:text-[56px] sm:tracking-[-0.045em]">
            открываю…
          </span>
        </h1>
      </section>

      {kind === "reels" || kind === "carousels" ? <Tiles colors={["t-wine", "t-green", "t-peach", "t-glass"]} className="grid-cols-2 lg:grid-cols-[1.15fr_1fr_1fr_1.2fr]" /> : null}
      {kind === "plan" ? <Tiles colors={["t-wine", "t-peach", "t-green"]} className="grid-cols-2 sm:grid-cols-3 [&>:first-child]:col-span-2 sm:[&>:first-child]:col-span-1" /> : null}

      {kind === "plan" ? (
        <div className="glass mt-6 rounded-[28px] p-3.5 sm:rounded-[36px] sm:p-[22px]">
          <span className="skel block h-5 w-40 rounded-full" />
          <div className="mt-5 grid grid-cols-2 gap-x-2.5 gap-y-4 sm:gap-x-3.5 md:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <span key={index} className="skel block aspect-[4/5] rounded-[20px]" style={wave(index + 2)} />
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-2.5 sm:mt-12 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 2xl:grid-cols-5">
          {Array.from({ length: 10 }, (_, index) => (
            <span key={index} className="skel block aspect-[4/5.6] rounded-[22px] sm:aspect-[4/5] sm:rounded-[28px]" style={wave(index + 2)} />
          ))}
        </div>
      )}
    </main>
  );
}

/** For pages with no outline of their own: one week of the plan, a PDF to print. */
export function SimpleLoading({ text }: { text: string }) {
  useMarkLoading();
  return (
    <main className="page-shell grid min-h-[70dvh] place-items-center" aria-busy="true">
      <span role="status" className="skel-text display text-[28px] sm:text-[40px]">
        {text}
      </span>
    </main>
  );
}
