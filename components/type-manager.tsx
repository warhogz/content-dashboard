"use client";

import { useState, useTransition, type FormEvent } from "react";
import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { deleteTypeAction, upsertTypeAction } from "@/lib/supabase/actions";
import { CardTypeRow } from "@/lib/types";
import { cn } from "@/lib/utils";

function Labeled({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <span className="pl-1 text-[12px] text-[var(--ink-soft)]">{label}</span>
      {children}
    </label>
  );
}

function NativeSelect({ name, defaultValue, options }: { name: string; defaultValue: string; options: string[] }) {
  return (
    <div className="relative">
      <select name={name} defaultValue={defaultValue} className="field cursor-pointer appearance-none bg-white/80 pr-10">
        {options.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
    </div>
  );
}

// iOS-style switch that still sends "is_active=on" with the form, like the old checkbox did.
function ActiveSwitch({ defaultChecked }: { defaultChecked: boolean }) {
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <div className="flex h-[46px] items-center justify-between gap-3 rounded-[14px] bg-white/80 pl-4 pr-2.5">
      <span className="text-[14px]">{checked ? "Активен" : "Выключен"}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label="Активен" onClick={() => setChecked((value) => !value)} className="switch" />
      {checked ? <input type="hidden" name="is_active" value="on" /> : null}
    </div>
  );
}

export function TypeManager({ types }: { types: CardTypeRow[] }) {
  const toast = useToast();
  const [selected, setSelected] = useState<CardTypeRow | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await upsertTypeAction(formData);
      toast.push({ title: res.ok ? "Тип сохранён" : "Ошибка", description: res.message });
      if (res.ok) setSelected(null);
    });
  }

  function del(id: string) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("id", id);
      const res = await deleteTypeAction(formData);
      toast.push({ title: res.ok ? "Тип удалён" : "Ошибка", description: res.message });
    });
  }

  return (
    <section className="glass noise rounded-[32px] p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="display text-[26px] sm:text-[30px]">Форматы роликов</h2>
          <p className="mt-1.5 text-[13px] text-[var(--ink-soft)]">Свои типы карточек: соотношение сторон, высота и обрезка по умолчанию.</p>
        </div>
        {selected ? (
          <span className="inline-flex h-8 items-center gap-2 rounded-full bg-[linear-gradient(135deg,rgba(110,38,57,.08),rgba(196,107,127,.14))] px-3 text-[12px] font-medium text-[var(--wine)]">
            <Pencil className="h-3.5 w-3.5" /> Правишь «{selected.title}»
          </span>
        ) : null}
      </div>

      <form key={selected?.id || "new"} onSubmit={submit} className="mt-6 grid gap-3 rounded-[24px] bg-white/55 p-3 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] sm:grid-cols-2 sm:p-4 lg:grid-cols-[1.3fr_1fr_130px_120px_130px_170px]">
        <input type="hidden" name="id" value={selected?.id || ""} />
        <Labeled label="Название">
          <input className="field bg-white/80" name="title" placeholder="Например, Reels" defaultValue={selected?.title || ""} />
        </Labeled>
        <Labeled label="Slug">
          <input className="field bg-white/80" name="slug" placeholder="reels" defaultValue={selected?.slug || ""} autoCapitalize="off" />
        </Labeled>
        <Labeled label="Стороны">
          <NativeSelect name="default_aspect_ratio" defaultValue={selected?.default_aspect_ratio || "custom"} options={["9:16", "16:9", "1:1", "4:5", "custom"]} />
        </Labeled>
        <Labeled label="Высота, px">
          <input className="field bg-white/80" name="default_height_px" type="number" placeholder="320" defaultValue={selected?.default_height_px || 320} />
        </Labeled>
        <Labeled label="Обрезка">
          <NativeSelect name="default_crop_mode" defaultValue={selected?.default_crop_mode || "cover"} options={["cover", "contain", "crop"]} />
        </Labeled>
        <Labeled label="Статус">
          <ActiveSwitch defaultChecked={selected?.is_active ?? true} />
        </Labeled>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-6 lg:justify-end">
          {selected ? (
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Отмена
            </Button>
          ) : null}
          <Button type="submit" disabled={pending} className="h-11 px-5">
            {selected ? "Обновить" : "Добавить формат"}
          </Button>
        </div>
      </form>

      <div className="mt-4 grid gap-2">
        {types.map((type) => (
          <div
            key={type.id}
            className={cn(
              "group flex flex-col gap-3 rounded-[22px] bg-white/75 py-3 pl-4 pr-3 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] transition-shadow sm:flex-row sm:items-center",
              selected?.id === type.id && "shadow-[inset_0_0_0_1.5px_rgba(143,58,80,.45)]"
            )}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[rgba(18,17,19,.05)] text-[12px] font-medium tabular-nums text-[var(--ink-soft)]">
                {type.default_aspect_ratio === "custom" ? "—" : type.default_aspect_ratio}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 truncate text-[15px] font-medium">
                  {type.title}
                  {!type.is_active ? <span className="rounded-full bg-[rgba(18,17,19,.06)] px-2 py-0.5 text-[11px] font-normal text-[var(--ink-soft)]">выключен</span> : null}
                </div>
                <div className="truncate text-[12px] text-[var(--ink-soft)]">
                  {type.slug} · {type.default_height_px}px · {type.default_crop_mode}
                </div>
              </div>
            </div>
            <div className="flex gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => setSelected(type)}>
                <Pencil className="h-3.5 w-3.5" /> Изменить
              </Button>
              <Button variant="ghost" size="sm" onClick={() => del(type.id)} aria-label={`Удалить «${type.title}»`} disabled={pending}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
        {!types.length ? <div className="px-1 py-3 text-[13px] text-[var(--ink-faint)]">Форматов пока нет</div> : null}
      </div>
    </section>
  );
}
