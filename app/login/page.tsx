"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);

  async function submit() {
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

  return (
    <main className="page-shell flex min-h-[100dvh] flex-col items-center justify-center gap-8 py-10">
      <a href="/" className="text-[20px] font-extrabold tracking-[0.3em]">NOBÉL</a>
      <Card className="w-full max-w-md">
        <CardContent className="space-y-5 p-6">
          <div>
            <CardTitle>Вход для правки</CardTitle>
            <CardDescription className="mt-1">
              Почта и пароль, которые тебе выдали
            </CardDescription>
          </div>

          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            placeholder="Email"
          />

          <Input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            placeholder="Пароль"
          />

          <Button
            className="w-full"
            onClick={submit}
            disabled={pending || !email || !password}
          >
            {pending ? "Входим..." : "Войти"}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
