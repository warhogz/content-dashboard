"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, Trash2, Upload } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselCover, FlagChip } from "@/components/carousels/carousel-parts";
import { Field, FormBlock, SelectField } from "@/components/section-kit";
import { CarouselSheet as Sheet } from "@/components/carousels/carousel-sheet";
import { Button } from "@/components/ui/button";
import { CAROUSEL_FLAGS, CAROUSEL_LINKS, CAROUSEL_SLUG } from "@/lib/carousels";
import type { CarouselPatch } from "@/lib/supabase/carousel-actions";
import { CarouselFlag, CarouselRow, CarouselStatusRow, ProjectKey } from "@/lib/types";

function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const store = useCarouselStore();
  const [uploading, setUploading] = useState(false);
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <input className="field !text-[16px] sm:!text-[15px]" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Ссылка из Dropbox" />
        <span className="relative inline-flex h-[46px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[14px] bg-white px-4 text-[14px] font-medium text-[var(--ink)] shadow-[inset_0_0_0_1px_var(--hair)] transition hover:shadow-[inset_0_0_0_1px_var(--hair-strong)]">
          <Upload className="h-4 w-4" />
          {uploading ? "…" : "Файл"}
          <input
            type="file"
            accept="image/*"
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setUploading(true);
              const url = await store.uploadImage(file);
              setUploading(false);
              if (url) onChange(url);
            }}
          />
        </span>
      </div>
    </Field>
  );
}

type Draft = {
  number: string;
  title: string;
  project: string;
  project_key: ProjectKey;
  status_id: string;
  flags: CarouselFlag[];
  cover_url: string;
  preview_url: string;
  slides_count: string;
  videos_count: string;
  dropbox_url: string;
  figma_url: string;
  texts_url: string;
  instagram_url: string;
  designer: string;
  copywriter: string;
  created_on: string;
  ready_at: string;
  publish_on: string;
  published_at: string;
  notes: string;
};

function toDraft(carousel: CarouselRow): Draft {
  return {
    number: String(carousel.number),
    title: carousel.title,
    project: carousel.project || "",
    project_key: carousel.project_key,
    status_id: carousel.status_id,
    flags: carousel.flags,
    cover_url: carousel.cover_url || "",
    preview_url: carousel.preview_url || "",
    slides_count: carousel.slides_count === null ? "" : String(carousel.slides_count),
    videos_count: carousel.videos_count === null ? "" : String(carousel.videos_count),
    dropbox_url: carousel.dropbox_url || "",
    figma_url: carousel.figma_url || "",
    texts_url: carousel.texts_url || "",
    instagram_url: carousel.instagram_url || "",
    designer: carousel.designer || "",
    copywriter: carousel.copywriter || "",
    created_on: carousel.created_on || "",
    ready_at: carousel.ready_at || "",
    publish_on: carousel.publish_on || "",
    published_at: carousel.published_at || "",
    notes: carousel.notes || ""
  };
}

export function CarouselEditor({ carousel, onClose }: { carousel: CarouselRow | null; onClose: () => void }) {
  const store = useCarouselStore();
  const [draft, setDraft] = useState<Draft | null>(carousel ? toDraft(carousel) : null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(carousel ? toDraft(carousel) : null);
  }, [carousel]);

  if (!carousel || !draft) return null;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => (current ? { ...current, [key]: value } : current));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const patch: CarouselPatch = {
      ...draft,
      number: Number(draft.number),
      slides_count: draft.slides_count === "" ? null : Number(draft.slides_count),
      videos_count: draft.videos_count === "" ? null : Number(draft.videos_count)
    };
    const saved = await store.update(carousel.id, patch);
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      title="Карусель"
      subtitle="Обязательны только номер и название"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" variant="accent" form="carousel-editor" disabled={saving}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <form id="carousel-editor" onSubmit={submit} className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
        <div className="flex items-start gap-4 md:block md:space-y-4">
          <CarouselCover src={draft.cover_url || null} alt={draft.title} className="aspect-[4/5] w-28 shrink-0 rounded-[22px] shadow-[var(--shadow-1)] md:w-full" />
          <Field label="Аккаунт">
            <div className="seg w-fit" role="radiogroup">
              {(["main", "mena"] as const).map((key) => (
                <button key={key} type="button" role="radio" aria-checked={draft.project_key === key} data-active={draft.project_key === key} onClick={() => set("project_key", key)}>
                  {key === "main" ? "LA" : "Mena"}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <div className="grid gap-6">
          <FormBlock title="Главное">
            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,1fr)]">
              <Field label="Номер">
                <input className="field !text-[16px] sm:!text-[15px]" type="number" inputMode="numeric" min={1} value={draft.number} onChange={(event) => set("number", event.target.value)} required />
              </Field>
              <Field label="Название">
                <input className="field !text-[16px] sm:!text-[15px]" value={draft.title} onChange={(event) => set("title", event.target.value)} required />
              </Field>
              <Field label="Проект / дом" className="col-span-2 sm:col-span-1">
                <input className="field !text-[16px] sm:!text-[15px]" value={draft.project} onChange={(event) => set("project", event.target.value)} placeholder="Dona Rosa" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_110px_110px]">
              <Field label="Статус" className="col-span-2 sm:col-span-1">
                <SelectField className="[&_select]:!text-[16px] sm:[&_select]:!text-[14px]" value={draft.status_id} onChange={(event) => set("status_id", event.target.value)}>
                  {store.statuses.map((status) => (
                    <option key={status.id} value={status.id}>
                      {status.title}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Слайдов">
                <input className="field !text-[16px] sm:!text-[15px]" type="number" inputMode="numeric" min={0} value={draft.slides_count} onChange={(event) => set("slides_count", event.target.value)} />
              </Field>
              <Field label="Из них видео">
                <input className="field !text-[16px] sm:!text-[15px]" type="number" inputMode="numeric" min={0} value={draft.videos_count} onChange={(event) => set("videos_count", event.target.value)} />
              </Field>
            </div>
            <Field label="Чего не хватает">
              <div className="flex flex-wrap gap-1.5">
                {CAROUSEL_FLAGS.map((flag) => (
                  <FlagChip
                    key={flag.value}
                    flag={flag.value}
                    active={draft.flags.includes(flag.value)}
                    onClick={() => set("flags", draft.flags.includes(flag.value) ? draft.flags.filter((item) => item !== flag.value) : [...draft.flags, flag.value])}
                  />
                ))}
              </div>
            </Field>
          </FormBlock>

          <FormBlock title="Картинки">
            <div className="grid gap-3 sm:grid-cols-2">
              <ImageField label="Обложка (4:5)" value={draft.cover_url} onChange={(value) => set("cover_url", value)} />
              <ImageField label="Все слайды одной картинкой" value={draft.preview_url} onChange={(value) => set("preview_url", value)} />
            </div>
          </FormBlock>

          <FormBlock title="Ссылки">
            <div className="grid gap-3 sm:grid-cols-2">
              {CAROUSEL_LINKS.map((link) => (
                <Field key={link.key} label={link.short}>
                  <input className="field !text-[16px] sm:!text-[15px]" inputMode="url" value={draft[link.key]} onChange={(event) => set(link.key, event.target.value)} placeholder="https://" />
                </Field>
              ))}
            </div>
          </FormBlock>

          <FormBlock title="Люди и даты">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Кто делает дизайн">
                <input className="field !text-[16px] sm:!text-[15px]" value={draft.designer} onChange={(event) => set("designer", event.target.value)} />
              </Field>
              <Field label="Кто пишет тексты">
                <input className="field !text-[16px] sm:!text-[15px]" value={draft.copywriter} onChange={(event) => set("copywriter", event.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Field label="Создана">
                <input className="field !text-[16px] sm:!text-[15px] [&::-webkit-date-and-time-value]:text-left" type="date" value={draft.created_on} onChange={(event) => set("created_on", event.target.value)} />
              </Field>
              <Field label="Стала «Готово»">
                <input className="field !text-[16px] sm:!text-[15px] [&::-webkit-date-and-time-value]:text-left" type="date" value={draft.ready_at} onChange={(event) => set("ready_at", event.target.value)} />
              </Field>
              <Field label="План публикации">
                <input className="field !text-[16px] sm:!text-[15px] [&::-webkit-date-and-time-value]:text-left" type="date" value={draft.publish_on} onChange={(event) => set("publish_on", event.target.value)} />
              </Field>
              <Field label="Опубликована">
                <input className="field !text-[16px] sm:!text-[15px] [&::-webkit-date-and-time-value]:text-left" type="date" value={draft.published_at} onChange={(event) => set("published_at", event.target.value)} />
              </Field>
            </div>
          </FormBlock>

          <FormBlock title="Заметки">
            <textarea className="field !text-[16px] sm:!text-[15px]" value={draft.notes} onChange={(event) => set("notes", event.target.value)} placeholder="Правки, идеи…" />
          </FormBlock>
        </div>
      </form>
    </Sheet>
  );
}

export function CarouselCreateDialog({
  open,
  onOpenChange,
  nextNumber,
  onCreate
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nextNumber: number;
  onCreate: (input: { number: number; title: string; status_id: string }) => Promise<boolean>;
}) {
  const store = useCarouselStore();
  const defaultStatus = store.statuses.find((status) => status.slug === CAROUSEL_SLUG.idea)?.id || store.statuses[0]?.id || "";
  const [number, setNumber] = useState(String(nextNumber));
  const [title, setTitle] = useState("");
  const [statusId, setStatusId] = useState(defaultStatus);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNumber(String(nextNumber));
    setTitle("");
    setStatusId(defaultStatus);
  }, [open, nextNumber, defaultStatus]);

  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      size="sm"
      title="Новая карусель"
      subtitle="Остальное можно добавить потом"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button type="submit" variant="accent" form="carousel-create" disabled={saving || !title.trim()}>
            {saving ? "Добавляю…" : "Добавить"}
          </Button>
        </>
      }
    >
      <form
        id="carousel-create"
        className="grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          const created = await onCreate({ number: Number(number), title, status_id: statusId });
          setSaving(false);
          if (created) onOpenChange(false);
        }}
      >
        <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3">
          <Field label="Номер">
            <input className="field !text-[16px] sm:!text-[15px]" type="number" inputMode="numeric" min={1} value={number} onChange={(event) => setNumber(event.target.value)} required />
          </Field>
          <Field label="Название">
            <input className="field !text-[16px] sm:!text-[15px]" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Family Room" required autoFocus />
          </Field>
        </div>
        <Field label="Статус">
          <SelectField className="[&_select]:!text-[16px] sm:[&_select]:!text-[14px]" value={statusId} onChange={(event) => setStatusId(event.target.value)}>
            {store.statuses.map((status) => (
              <option key={status.id} value={status.id}>
                {status.title}
              </option>
            ))}
          </SelectField>
        </Field>
      </form>
    </Sheet>
  );
}

export function CarouselStatusManager({
  open,
  onOpenChange,
  statuses,
  onSave,
  onMove,
  onDelete
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  statuses: CarouselStatusRow[];
  onSave: (input: { id?: string; title: string; color: string }) => Promise<boolean>;
  onMove: (id: string, direction: -1 | 1) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState<Record<string, { title: string; color: string }>>({});
  const [newTitle, setNewTitle] = useState("");
  const [newColor, setNewColor] = useState("#38bdf8");

  useEffect(() => {
    if (open) setDrafts(Object.fromEntries(statuses.map((status) => [status.id, { title: status.title, color: status.color }])));
  }, [open, statuses]);

  const fixed = new Set<string>(Object.values(CAROUSEL_SLUG));

  const colorInput = "h-[46px] w-[46px] shrink-0 cursor-pointer rounded-full bg-white p-1 shadow-[inset_0_0_0_1px_var(--hair)]";

  return (
    <Sheet open={open} onClose={() => onOpenChange(false)} size="md" title="Статусы" subtitle="Название, цвет и порядок. Изменения сразу видны на доске.">
      <div className="grid gap-2">
        {statuses.map((status, index) => {
          const draft = drafts[status.id] || { title: status.title, color: status.color };
          const changed = draft.title !== status.title || draft.color !== status.color;
          return (
            <div key={status.id} className="flex items-center gap-1.5 sm:gap-2">
              <input
                type="color"
                value={draft.color}
                onChange={(event) => setDrafts((current) => ({ ...current, [status.id]: { ...draft, color: event.target.value } }))}
                className={colorInput}
                aria-label="Цвет"
              />
              <input className="field min-w-0 !text-[16px] sm:!text-[15px]" value={draft.title} onChange={(event) => setDrafts((current) => ({ ...current, [status.id]: { ...draft, title: event.target.value } }))} />
              {changed ? (
                <Button size="sm" className="h-[46px] shrink-0 px-3 sm:px-3.5" onClick={() => onSave({ id: status.id, ...draft })} aria-label="Сохранить" title="Сохранить">
                  <Check className="h-4 w-4 sm:hidden" />
                  <span className="hidden sm:inline">Сохранить</span>
                </Button>
              ) : null}
              <Button variant="ghost" size="icon" disabled={index === 0} onClick={() => onMove(status.id, -1)} aria-label="Выше" title="Выше">
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" disabled={index === statuses.length - 1} onClick={() => onMove(status.id, 1)} aria-label="Ниже" title="Ниже">
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={fixed.has(status.slug)}
                title={fixed.has(status.slug) ? "Этот статус нужен сайту, его можно только переименовать" : "Удалить статус"}
                onClick={() => onDelete(status.id)}
                aria-label="Удалить"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          );
        })}

        <form
          className="mt-4 flex items-center gap-2 border-t border-[var(--hair)] pt-5"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await onSave({ title: newTitle, color: newColor })) setNewTitle("");
          }}
        >
          <input type="color" value={newColor} onChange={(event) => setNewColor(event.target.value)} className={colorInput} aria-label="Цвет" />
          <input className="field min-w-0 !text-[16px] sm:!text-[15px]" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Новый статус" />
          <Button type="submit" className="h-[46px]" disabled={!newTitle.trim()}>
            Добавить
          </Button>
        </form>
      </div>
    </Sheet>
  );
}
