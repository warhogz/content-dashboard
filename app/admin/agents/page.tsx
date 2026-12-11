import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CopyField } from "@/components/copy-field";
import { agentKeys } from "@/lib/agent/keys";
import { AGENT_TOOLS } from "@/lib/agent/tools";
import { officeToken } from "@/lib/office/store";
import { canEdit } from "@/lib/supabase/access";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const box = "rounded-[24px] bg-white/70 p-5 shadow-[inset_0_0_0_1px_var(--hair)] sm:p-6";

// Ready-to-copy addresses for connecting Claude or ChatGPT as an admin. Only for signed-in admins: the page shows the keys.
export default async function AgentsPage() {
  // Local preview without a database has no sign-in, like the rest of the admin.
  if (hasSupabase() && !(await canEdit())) redirect("/login?next=/admin/agents");

  const host = (await headers()).get("host") || "nobel-content.vercel.app";
  const origin = `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
  const keys = agentKeys();
  const office = officeToken();

  return (
    <main className="page-shell pb-24 pt-6 sm:pt-10">
      <div className="flex items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]">
        <span className="dot-live" />
        Режим правки
      </div>
      <h1 className="display mt-3 text-[38px] sm:mt-4 sm:text-[60px]">
        ИИ-агенты
        <span className="display-sub mt-1 text-[24px] tracking-[-0.035em] sm:text-[40px]">Claude и ChatGPT как админ сайта</span>
      </h1>

      {!keys.length ? (
        <section className={`${box} mt-8`}>
          <h2 className="text-[20px] font-medium tracking-[-0.02em]">Сначала один раз включить</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] text-[var(--ink-soft)]">
            <li>Vercel → проект → Settings → Environment Variables.</li>
            <li>
              Добавить переменную <b>AGENT_API_KEYS</b>, значение — длинный случайный ключ (минимум 24 знака). Можно несколько через запятую, с именами:{" "}
              <code>claude:КЛЮЧ1,chatgpt:КЛЮЧ2</code>.
            </li>
            <li>Deployments → у последнего «Redeploy». Потом обновить эту страницу — здесь появятся готовые ссылки.</li>
          </ol>
        </section>
      ) : (
        keys.map((item) => (
          <section key={item.name} className={`${box} mt-8`}>
            <div className="text-[13px] font-medium uppercase tracking-[0.08em] text-[var(--ink-faint)]">ключ «{item.name}»</div>

            <h2 className="mt-3 text-[20px] font-medium tracking-[-0.02em]">Ссылка для коннектора (Claude и ChatGPT)</h2>
            <p className="mt-1 text-[14px] text-[var(--ink-soft)]">Вставить как адрес MCP-сервера, вход — «без авторизации». Ключ уже внутри ссылки, никому её не пересылай.</p>
            <div className="mt-3">
              <CopyField value={`${origin}/api/agent/mcp/${item.key}`} secret />
            </div>

            <h2 className="mt-6 text-[20px] font-medium tracking-[-0.02em]">Для своего GPT в ChatGPT (Actions)</h2>
            <p className="mt-1 text-[14px] text-[var(--ink-soft)]">Схема — «Import from URL», вход — API Key, тип Bearer, сам ключ ниже.</p>
            <div className="mt-3 grid gap-2">
              <CopyField value={`${origin}/api/agent/openapi`} />
              <CopyField value={item.key} secret />
            </div>
          </section>
        ))
      )}

      {office ? (
        <section className={`${box} mt-4`}>
          <h2 className="text-[20px] font-medium tracking-[-0.02em]">Офис Pinterest · секретная ссылка</h2>
          <p className="mt-1 text-[14px] text-[var(--ink-soft)]">
            Живой 3D-офис команды агентов Pinterest. Кнопки на сайте нет, страница открывается только по этой ссылке. Данные присылает компьютер команды
            тем же ключом агента (POST /api/office/push).
          </p>
          <div className="mt-3">
            <CopyField value={`${origin}/office/${office}`} secret />
          </div>
        </section>
      ) : null}

      <section className={`${box} mt-4`}>
        <h2 className="text-[20px] font-medium tracking-[-0.02em]">Что умеет агент · {AGENT_TOOLS.length} команд</h2>
        <p className="mt-1 text-[14px] text-[var(--ink-soft)]">Удалять навсегда не может: ролики и посты — в корзину, карусели — в архив. Каждое изменение пишется в логи Vercel.</p>
        <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-[14px] sm:grid-cols-2">
          {AGENT_TOOLS.map((tool) => (
            <li key={tool.name}>
              <b className="font-medium">{tool.title}</b> <span className="font-mono text-[12px] text-[var(--ink-faint)]">{tool.name}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
