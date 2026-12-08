"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ArrowUpRight, Lock, Mail } from "lucide-react";
import { useToast } from "@/components/ui/toast";

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (pending || !email || !password) return;
    setPending(true);

    const supabase = createSupabaseBrowserClient();

    if (!supabase) {
      toast.push({
        title: "Supabase не настроен",
        description: "Проверь env-файл"
      });
      setPending(false);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    setPending(false);

    if (error) {
      toast.push({
        title: "Ошибка входа",
        description: error.message
      });
      return;
    }

    toast.push({
      title: "Успешный вход"
    });

    const next = new URLSearchParams(window.location.search).get("next");
    router.push(next && next.startsWith("/admin") ? next : "/admin");
    router.refresh();
  }

  const ready = Boolean(email && password) && !pending;

  return (
    <main className="page-shell relative flex min-h-[100dvh] flex-col items-center justify-center pb-[max(40px,env(safe-area-inset-bottom))] pt-[max(40px,env(safe-area-inset-top))]">
      <a href="/" className="rv mb-8 flex items-baseline gap-2.5" style={{ "--i": 1 } as CSSProperties}>
        <span className="text-[18px] font-semibold tracking-[.26em]">NOBÉL</span>
        <span className="text-[12px] font-[450] text-[var(--ink-soft)]">Content</span>
      </a>

      <form
        onSubmit={submit}
        className="glass noise rv w-full max-w-[420px] rounded-[32px] p-5 sm:rounded-[36px] sm:p-8"
        style={{ "--i": 2 } as CSSProperties}
      >
        <div>
          <div className="flex items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]">
            <span className="dot-live" />
            Режим правки
          </div>
          <h1 className="display mt-3 text-[34px] sm:text-[44px]">
            Вход для правки
            <span className="display-sub mt-1.5 text-[18px] leading-[1.2] tracking-[-0.02em] sm:text-[22px]">почта и пароль, которые тебе выдали</span>
          </h1>
        </div>

        <div className="mt-6 grid gap-2.5 sm:mt-7">
          <label className="relative block">
            <span className="sr-only">Email</span>
            <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" strokeWidth={1.7} />
            <input
              className="field h-[54px] rounded-[18px] bg-white/80 pl-11 text-[16px]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="Email"
            />
          </label>
          <label className="relative block">
            <span className="sr-only">Пароль</span>
            <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" strokeWidth={1.7} />
            <input
              className="field h-[54px] rounded-[18px] bg-white/80 pl-11 text-[16px]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete="current-password"
              placeholder="Пароль"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={!ready}
          className="wine group mt-5 flex h-[54px] w-full items-center justify-between rounded-full pl-6 pr-2 text-[15px] font-medium transition-all duration-300 [transition-timing-function:var(--ease)] hover:brightness-110 active:scale-[.98] disabled:opacity-45 disabled:shadow-none"
        >
          {pending ? "Входим…" : "Войти"}
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white/[.18]">
            <ArrowUpRight className="arrow-turn h-4 w-4" />
          </span>
        </button>
      </form>

      <a href="/" className="rv mt-5 inline-flex h-11 items-center px-3 text-[14px] text-[var(--ink-soft)] transition hover:text-[var(--ink)]" style={{ "--i": 3 } as CSSProperties}>
        ← Вернуться к просмотру
      </a>
    </main>
  );
}
