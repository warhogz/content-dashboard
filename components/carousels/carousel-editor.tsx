"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Trash2, Upload } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselCover, FlagChip } from "@/components/carousels/carousel-parts";
import { ProjectSegmentedToggle } from "@/components/project-segmented-toggle";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CAROUSEL_FLAGS, CAROUSEL_LINKS, CAROUSEL_SLUG } from "@/lib/carousels";
import type { CarouselPatch } from "@/lib/supabase/carousel-actions";
import { CarouselFlag, CarouselRow, CarouselStatusRow, ProjectKey } from "@/lib/types";

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`grid gap-1.5 ${className || ""}`}>
      <span className="text-[11px] uppercase tracking-[0.16em]" style={{ color: "var(--theme-text-muted)" }}>
        {label}
      </span>
      {children}
    </label>
  );
}

function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const store = useCarouselStore();
  const [uploading, setUploading] = useState(false);
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <Input value={value} onChange={(event) => onChange(event.target.value)} placeholder="Ссылка на файл в Dropbox" />
        <span
          className="relative inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl border px-3 text-sm transition hover:bg-[var(--theme-surface-strong)]"
          style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)", color: "var(--theme-text)" }}
        >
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
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Карусель" description="Все поля, кроме номера и названия, можно оставить пустыми." className="sm:max-w-5xl">
      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="space-y-3">
          <CarouselCover key={draft.cover_url || "none"} src={draft.cover_url || null} alt={draft.title} className="aspect-[4/5]" />
          <ProjectSegmentedToggle
            value={draft.project_key}
            onChange={(value) => set("project_key", value)}
            options={[
              { value: "main", label: "LA" },
              { value: "mena", label: "Mena" }
            ]}
          />
        </div>

        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)]">
            <Field label="Номер">
              <Input type="number" min={1} value={draft.number} onChange={(event) => set("number", event.target.value)} required />
            </Field>
            <Field label="Название">
              <Input value={draft.title} onChange={(event) => set("title", event.target.value)} required />
            </Field>
            <Field label="Проект / дом">
              <Input value={draft.project} onChange={(event) => set("project", event.target.value)} placeholder="Dona Rosa" />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_110px_110px]">
            <Field label="Статус">
              <Select value={draft.status_id} onChange={(event) => set("status_id", event.target.value)}>
                {store.statuses.map((status) => (
                  <option key={status.id} value={status.id}>
                    {status.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Слайдов">
              <Input type="number" min={0} value={draft.slides_count} onChange={(event) => set("slides_count", event.target.value)} />
            </Field>
            <Field label="Из них видео">
              <Input type="number" min={0} value={draft.videos_count} onChange={(event) => set("videos_count", event.target.value)} />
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

          <div className="grid gap-3 sm:grid-cols-2">
            <ImageField label="Обложка (4:5)" value={draft.cover_url} onChange={(value) => set("cover_url", value)} />
            <ImageField label="Превью всех слайдов" value={draft.preview_url} onChange={(value) => set("preview_url", value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {CAROUSEL_LINKS.map((link) => (
              <Field key={link.key} label={link.short}>
                <Input value={draft[link.key]} onChange={(event) => set(link.key, event.target.value)} placeholder="https://" />
              </Field>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Кто делает дизайн">
              <Input value={draft.designer} onChange={(event) => set("designer", event.target.value)} />
            </Field>
            <Field label="Кто пишет тексты">
              <Input value={draft.copywriter} onChange={(event) => set("copywriter", event.target.value)} />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Создана">
              <Input type="date" value={draft.created_on} onChange={(event) => set("created_on", event.target.value)} />
            </Field>
            <Field label="Стала «Готово»">
              <Input type="date" value={draft.ready_at} onChange={(event) => set("ready_at", event.target.value)} />
            </Field>
            <Field label="План публикации">
              <Input type="date" value={draft.publish_on} onChange={(event) => set("publish_on", event.target.value)} />
            </Field>
            <Field label="Опубликована">
              <Input type="date" value={draft.published_at} onChange={(event) => set("published_at", event.target.value)} />
            </Field>
          </div>

          <Field label="Заметки">
            <Textarea value={draft.notes} onChange={(event) => set("notes", event.target.value)} placeholder="Правки владельца, идеи…" />
          </Field>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={onClose}>
              Отмена
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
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
    <Dialog open={open} onOpenChange={onOpenChange} title="Новая карусель" description="Номер, название и статус. Остальное можно добавить потом." className="sm:max-w-lg">
      <form
        className="grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          const created = await onCreate({ number: Number(number), title, status_id: statusId });
          setSaving(false);
          if (created) onOpenChange(false);
        }}
      >
        <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-3">
          <Field label="Номер">
            <Input type="number" min={1} value={number} onChange={(event) => setNumber(event.target.value)} required />
          </Field>
          <Field label="Название">
            <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Family Room" required autoFocus />
          </Field>
        </div>
        <Field label="Статус">
          <Select value={statusId} onChange={(event) => setStatusId(event.target.value)}>
            {store.statuses.map((status) => (
              <option key={status.id} value={status.id}>
                {status.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button type="submit" disabled={saving || !title.trim()}>
            {saving ? "Добавляю…" : "Добавить"}
          </Button>
        </div>
      </form>
    </Dialog>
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Статусы каруселей" description="Переименуй, поменяй цвет и порядок или добавь новый. Изменения сразу видны на доске." className="sm:max-w-2xl">
      <div className="grid gap-2">
        {statuses.map((status, index) => {
          const draft = drafts[status.id] || { title: status.title, color: status.color };
          const changed = draft.title !== status.title || draft.color !== status.color;
          return (
            <div key={status.id} className="flex items-center gap-2">
              <input
                type="color"
                value={draft.color}
                onChange={(event) => setDrafts((current) => ({ ...current, [status.id]: { ...draft, color: event.target.value } }))}
                className="h-11 w-11 shrink-0 cursor-pointer rounded-2xl border p-1"
                style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)" }}
                aria-label="Цвет"
              />
              <Input value={draft.title} onChange={(event) => setDrafts((current) => ({ ...current, [status.id]: { ...draft, title: event.target.value } }))} />
              <Button variant="outline" size="sm" disabled={!changed} onClick={() => onSave({ id: status.id, ...draft })}>
                OK
              </Button>
              <Button variant="ghost" size="icon" disabled={index === 0} onClick={() => onMove(status.id, -1)} aria-label="Выше">
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" disabled={index === statuses.length - 1} onClick={() => onMove(status.id, 1)} aria-label="Ниже">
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
          className="mt-3 flex items-center gap-2 border-t pt-4"
          style={{ borderColor: "var(--theme-border)" }}
          onSubmit={async (event) => {
            event.preventDefault();
            if (await onSave({ title: newTitle, color: newColor })) setNewTitle("");
          }}
        >
          <input
            type="color"
            value={newColor}
            onChange={(event) => setNewColor(event.target.value)}
            className="h-11 w-11 shrink-0 cursor-pointer rounded-2xl border p-1"
            style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)" }}
            aria-label="Цвет"
          />
          <Input value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Новый статус" />
          <Button type="submit" disabled={!newTitle.trim()}>
            Добавить
          </Button>
        </form>
      </div>
    </Dialog>
  );
}
