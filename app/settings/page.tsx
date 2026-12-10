import { getAdminData } from "@/lib/supabase/data";
import { PlanMetadataManager } from "@/components/plan-metadata-manager";
import { TypeManager } from "@/components/type-manager";

export const dynamic = "force-dynamic";

// Statuses of reels are fixed now (Готов к публикации / Пробный режим / Корзина),
// so only the plan lists and the reel formats can be changed here.
export default async function SettingsPage() {
  const { types, catalogs } = await getAdminData();

  return (
    <main className="page-shell pb-24 pt-6 sm:pt-10 [&_.field]:text-[16px] sm:[&_.field]:text-[15px]">
      <div className="rv flex items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]" style={{ "--i": 1 } as React.CSSProperties}>
        <span className="dot-live" />
        Режим правки
      </div>
      <h1 className="display rv mt-3 text-[38px] sm:mt-4 sm:text-[60px] lg:text-[68px]" style={{ "--i": 2 } as React.CSSProperties}>
        Настройки
        <span className="display-sub mt-1 text-[24px] tracking-[-0.035em] sm:text-[44px] lg:text-[52px] lg:tracking-[-0.045em]">списки для плана и форматы роликов</span>
      </h1>
      <a href="/admin/agents" className="chip rv mt-6 inline-flex" style={{ "--i": 3 } as React.CSSProperties}>
        ИИ-агенты: подключить Claude или ChatGPT →
      </a>
      <div className="rv mt-8 grid gap-3 sm:mt-10 sm:gap-4" style={{ "--i": 4 } as React.CSSProperties}>
        <PlanMetadataManager catalogs={catalogs} />
        <TypeManager types={types} />
      </div>
    </main>
  );
}
