import { getAdminData } from "@/lib/supabase/data";
import { PlanMetadataManager } from "@/components/plan-metadata-manager";
import { TypeManager } from "@/components/type-manager";

export const dynamic = "force-dynamic";

// Statuses of reels are fixed now (Готов к публикации / Пробный режим / Корзина),
// so only the plan lists and the reel formats can be changed here.
export default async function SettingsPage() {
  const { types, catalogs } = await getAdminData();

  return (
    <main className="page-shell pb-16 pt-6 sm:pt-10">
      <div className="eyebrow">Режим правки</div>
      <h1 className="display mt-1 text-[44px] sm:text-[56px]">Настройки</h1>
      <div className="mt-8 grid gap-8">
        <PlanMetadataManager catalogs={catalogs} />
        <TypeManager types={types} />
      </div>
    </main>
  );
}
