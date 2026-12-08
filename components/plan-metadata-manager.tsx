"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { mergeCatalogValues } from "@/lib/plan/catalogs";
import { deletePlanMetadataCatalogItemAction, upsertPlanMetadataCatalogItemAction } from "@/lib/supabase/plan-catalog-actions";
import { PlanMetadataCatalogKind, PlanMetadataCatalogs } from "@/lib/types";

const SECTIONS: Array<{ kind: PlanMetadataCatalogKind; title: string; hint: string; placeholder: string }> = [
  { kind: "projects", title: "Проекты", hint: "Объекты и серии, к которым относятся ролики", placeholder: "Новый проект" },
  { kind: "rooms", title: "Комнаты и зоны", hint: "Кухня, спальня, фасад и так далее", placeholder: "Новая комната" }
];

function CatalogSection({
  kind,
  title,
  hint,
  placeholder,
  initial
}: {
  kind: PlanMetadataCatalogKind;
  title: string;
  hint: string;
  placeholder: string;
  initial: string[];
}) {
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    const previous = editing;
    const formData = new FormData();
    formData.set("kind", kind);
    formData.set("value", value);
    if (previous) formData.set("previous_value", previous);

    startTransition(async () => {
      const result = await upsertPlanMetadataCatalogItemAction(formData);
      if (!result.ok) {
        toast.push({ title: "Не сохранилось", description: result.message });
        return;
      }
      setValues((list) => mergeCatalogValues(previous ? list.map((item) => (item === previous ? value : item)) : [...list, value]));
      setEditing(null);
      setDraft("");
      toast.push({ title: previous ? "Переименовали" : "Добавили" });
    });
  }

  function remove(value: string) {
    const formData = new FormData();
    formData.set("kind", kind);
    formData.set("value", value);
    startTransition(async () => {
      const result = await deletePlanMetadataCatalogItemAction(formData);
      if (!result.ok) {
        toast.push({ title: "Не удалилось", description: result.message });
        return;
      }
      setValues((list) => list.filter((item) => item !== value));
      if (editing === value) {
        setEditing(null);
        setDraft("");
      }
      toast.push({ title: "Удалили" });
    });
  }

  return (
    <section>
      <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">{title}</h3>
      <p className="mt-0.5 text-[13px] text-[var(--ink-faint)]">{hint}</p>

      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={editing ? `Новое название для «${editing}»` : placeholder} className="field h-11 rounded-full px-4" />
        <Button type="submit" size="md" className="h-11 rounded-full px-5" disabled={pending || !draft.trim()}>
          {editing ? "Сохранить" : "Добавить"}
        </Button>
        {editing ? (
          <Button
            variant="ghost"
            className="h-11 rounded-full"
            onClick={() => {
              setEditing(null);
              setDraft("");
            }}
          >
            Отмена
          </Button>
        ) : null}
      </form>

      <div className="mt-3 flex flex-wrap gap-2">
        {values.map((value) => (
          <span key={value} className="chip h-9 gap-1 pr-1.5" data-active={editing === value}>
            {value}
            <button
              type="button"
              aria-label={`Переименовать «${value}»`}
              onClick={() => {
                setEditing(value);
                setDraft(value);
              }}
              className="grid h-6 w-6 place-items-center rounded-full opacity-60 hover:opacity-100"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Удалить «${value}»`}
              disabled={pending}
              onClick={() => remove(value)}
              className="grid h-6 w-6 place-items-center rounded-full opacity-60 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        {!values.length ? <span className="text-[13px] text-[var(--ink-faint)]">Пока пусто</span> : null}
      </div>
    </section>
  );
}

/** Lists of projects and rooms used in the reel editor and the plan. */
export function PlanMetadataManager({ catalogs }: { catalogs: PlanMetadataCatalogs }) {
  return (
    <div className="grid gap-8">
      {SECTIONS.map((section) => (
        <CatalogSection key={section.kind} {...section} initial={catalogs[section.kind]} />
      ))}
    </div>
  );
}
