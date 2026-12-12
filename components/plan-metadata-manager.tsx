"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Pencil, Plus, X } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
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
  const [removing, setRemoving] = useState<string | null>(null);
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
    <section className="glass noise flex flex-col rounded-[28px] p-5 sm:rounded-[32px] sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display text-[26px] sm:text-[30px]">{title}</h2>
          <p className="mt-1.5 text-[13px] text-[var(--ink-soft)]">{hint}</p>
        </div>
        <span className="num shrink-0 text-[44px] text-[var(--ink-faint)]">{values.length}</span>
      </div>

      <form onSubmit={submit} className="mt-5 flex flex-wrap gap-2">
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={editing ? `Новое название для «${editing}»` : placeholder} className="field h-11 min-w-[140px] flex-1 rounded-full bg-white/80 px-4" />
        <Button type="submit" size="md" className="h-11 rounded-full px-5" disabled={pending || !draft.trim()}>
          {editing ? null : <Plus className="h-4 w-4" />}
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

      <div className="mt-4 flex flex-wrap gap-2">
        {values.map((value) => (
          <span key={value} className="chip h-10 gap-0.5 pr-1 animate-[popIn_.4s_var(--spring)_both]" data-active={editing === value}>
            {value}
            <button
              type="button"
              aria-label={`Переименовать «${value}»`}
              onClick={() => {
                setEditing(value);
                setDraft(value);
              }}
              className="grid h-8 w-8 place-items-center rounded-full opacity-60 transition hover:bg-[rgba(18,17,19,.06)] hover:opacity-100 active:scale-90"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Удалить «${value}»`}
              disabled={pending}
              onClick={() => setRemoving(value)}
              className="grid h-8 w-8 place-items-center rounded-full opacity-60 transition hover:bg-[rgba(18,17,19,.06)] hover:opacity-100 active:scale-90"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        {!values.length ? <span className="text-[13px] text-[var(--ink-faint)]">Пока пусто</span> : null}
      </div>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Удалить «${removing}»?`}
        description={`Название пропадёт из списка «${title}».`}
        confirmLabel="Удалить"
        onConfirm={() => {
          if (removing !== null) remove(removing);
          setRemoving(null);
        }}
      />
    </section>
  );
}

/** Lists of projects and rooms used in the reel editor and the plan. */
export function PlanMetadataManager({ catalogs }: { catalogs: PlanMetadataCatalogs }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
      {SECTIONS.map((section) => (
        <CatalogSection key={section.kind} {...section} initial={catalogs[section.kind]} />
      ))}
    </div>
  );
}
