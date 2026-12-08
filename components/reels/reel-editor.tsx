"use client";

import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { Check, ImagePlus, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ReelCover } from "@/components/reels/reel-card";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { upsertCardAction } from "@/lib/supabase/card-actions";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import { cleanRefUrl, READY_STATUS_SLUG, TRIAL_STATUS_SLUG } from "@/lib/reels";
import { cn } from "@/lib/utils";
import type { CardTypeRow, ContentCard, PlanMetadataCatalogs, ProjectKey, StatusRow } from "@/lib/types";

function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[13px] font-medium text-[var(--ink-soft)]">{label}</span>
      {children}
      {hint ? <span className="block text-[12px] text-[var(--ink-faint)]">{hint}</span> : null}
    </label>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className={cn("flex h-11 items-center gap-2.5 rounded-full border px-4 text-[14px] font-semibold transition", checked ? "border-[var(--ink)] bg-white" : "border-[var(--hair)] bg-white text-[var(--ink-soft)]")}
    >
      <span className={cn("grid h-5 w-5 place-items-center rounded-md border-[1.5px]", checked ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--ink-faint)]")}>
        {checked ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
      </span>
      {label}
    </button>
  );
}

export function ReelEditor({
  open,
  card,
  account,
  statuses,
  types,
  catalogs,
  onClose,
  onSaved
}: {
  open: boolean;
  card: ContentCard | null;
  account: ProjectKey;
  statuses: StatusRow[];
  types: CardTypeRow[];
  catalogs: PlanMetadataCatalogs;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const fileInput = useRef<HTMLInputElement>(null);

  const statusSlug = statuses.find((status) => status.id === (card?.archived_from_status_id || card?.status_id))?.slug;
  const [projectKey, setProjectKey] = useState<ProjectKey>(card?.project_key || account);
  const [trial, setTrial] = useState(statusSlug === TRIAL_STATUS_SLUG);
  const [thumbnail, setThumbnail] = useState(card?.thumbnail_url || "");
  const [ref, setRef] = useState(card?.ref_url || "");
  const [refNote, setRefNote] = useState("");
  const [readyForPlan, setReadyForPlan] = useState(card ? Boolean(card.ready_for_plan) : true);
  const [hidden, setHidden] = useState(Boolean(card?.is_hidden));
  const [pinned, setPinned] = useState(Boolean(card?.is_pinned));
  const [uploading, setUploading] = useState(false);

  const typeId = card?.type_id || types.find((type) => type.slug === "reels")?.id || types[0]?.id || "";
  const statusId = (slug: string) => statuses.find((status) => status.slug === slug)?.id;

  function tidyRef(value: string) {
    const clean = cleanRefUrl(value);
    setRef(clean);
    setRefNote(clean !== value.trim() && value.trim() ? "Убрала лишний хвост «?…» из ссылки Instagram" : "");
  }

  async function upload(file: File) {
    if (!supabase) {
      toast.push({ title: "Загрузка работает только на живом сайте", description: "Можно вставить ссылку на картинку." });
      return;
    }
    setUploading(true);
    try {
      const optimized = await optimizeImageForUpload(file, { maxDimension: 1600, quality: 0.82 });
      const ext = optimized.file.type === "image/png" ? "png" : optimized.file.type === "image/webp" ? "webp" : "jpg";
      const path = `cards/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("thumbnails").upload(path, optimized.file, { upsert: true, contentType: optimized.file.type });
      if (error) throw error;
      setThumbnail(supabase.storage.from("thumbnails").getPublicUrl(path).data.publicUrl);
    } catch (error) {
      toast.push({ title: "Не получилось загрузить обложку", description: error instanceof Error ? error.message : String(error) });
    } finally {
      setUploading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const chosenStatus = statusId(trial ? TRIAL_STATUS_SLUG : READY_STATUS_SLUG) || card?.status_id || statuses[0]?.id || "";
    form.set("status_id", chosenStatus);
    form.set("project_key", projectKey);
    form.set("thumbnail_url", thumbnail);
    form.set("ref_url", cleanRefUrl(ref));
    if (readyForPlan) form.set("ready_for_plan", "on");
    if (hidden) form.set("is_hidden", "on");
    if (pinned) form.set("is_pinned", "on");

    startTransition(async () => {
      const result = await upsertCardAction(form);
      if (!result.ok) {
        toast.push({ title: "Не сохранилось", description: result.message });
        return;
      }
      toast.push({ title: card ? "Сохранено" : "Ролик добавлен" });
      onSaved();
    });
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={card ? "Редактировать ролик" : "Новый ролик"}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            Отмена
          </Button>
          <Button size="lg" className="flex-[2]" type="submit" form="reel-editor" disabled={pending || uploading}>
            {pending ? "Сохраняю…" : "Сохранить"}
          </Button>
        </div>
      }
    >
      <form id="reel-editor" onSubmit={submit} className="space-y-5 p-5">
        <input type="hidden" name="id" value={card?.id || ""} />
        <input type="hidden" name="aspect_ratio" value={card?.aspect_ratio || "9:16"} />
        <input type="hidden" name="height_px" value={card?.height_px || 420} />
        <input type="hidden" name="crop_mode" value={card?.crop_mode || "cover"} />
        <input type="hidden" name="subtitle" value={card?.subtitle || ""} />

        <div className="flex gap-4">
          <button type="button" onClick={() => fileInput.current?.click()} className="relative w-[96px] shrink-0 overflow-hidden rounded-xl" title="Загрузить обложку">
            <ReelCover src={thumbnail} alt="Обложка" className="aspect-[3/4] w-full" />
            <span className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-lg bg-white/90 py-1 text-[11px] font-medium">
              <ImagePlus className="h-3.5 w-3.5" /> {uploading ? "…" : "Файл"}
            </span>
          </button>
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(event) => event.target.files?.[0] && upload(event.target.files[0])} />
          <div className="min-w-0 flex-1 space-y-3">
            <Field label="Название">
              <input name="title" required defaultValue={card?.title || ""} className="field" placeholder="Например, Fire Lounge" />
            </Field>
            <Field label="Обложка (ссылка)">
              <input value={thumbnail} onChange={(event) => setThumbnail(event.target.value)} className="field" placeholder="Ссылка Dropbox на картинку" />
            </Field>
          </div>
        </div>

        <Field label="Папка с видео в Dropbox">
          <input name="link" required defaultValue={card?.link || ""} className="field" placeholder="https://www.dropbox.com/…" inputMode="url" />
        </Field>

        <Field
          label="Ссылка на REF (если есть)"
          hint={
            refNote ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--state-published)]">
                <Sparkles className="h-3.5 w-3.5" /> {refNote}
              </span>
            ) : (
              "Хвост «?igsh=…» после копирования из Instagram уберётся сам"
            )
          }
        >
          <input
            value={ref}
            onChange={(event) => setRef(event.target.value)}
            onBlur={(event) => tidyRef(event.target.value)}
            onPaste={(event) => {
              event.preventDefault();
              tidyRef(event.clipboardData.getData("text"));
            }}
            className="field"
            placeholder="https://www.instagram.com/reel/…"
            inputMode="url"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Аккаунт">
            <div className="grid grid-cols-2 gap-1 rounded-full bg-[#f1f2f3] p-1">
              {(["main", "mena"] as ProjectKey[]).map((key) => (
                <button key={key} type="button" onClick={() => setProjectKey(key)} className={cn("h-9 rounded-full text-[14px] font-medium", projectKey === key ? "bg-[var(--ink)] text-white" : "text-[var(--ink-soft)]")}>
                  {ACCOUNT_LABEL[key]}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Статус">
            <div className="grid grid-cols-2 gap-1 rounded-full bg-[#f1f2f3] p-1">
              {[
                { value: false, label: "Готов" },
                { value: true, label: "Пробный" }
              ].map((option) => (
                <button key={option.label} type="button" onClick={() => setTrial(option.value)} className={cn("h-9 rounded-full text-[14px] font-medium", trial === option.value ? "bg-[var(--ink)] text-white" : "text-[var(--ink-soft)]")}>
                  {option.label}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Проект">
            <input name="project_name" defaultValue={card?.project_name || ""} list="reel-projects" className="field" placeholder="—" />
          </Field>
          <Field label="Зона / комната">
            <input name="room_zone" defaultValue={card?.room_zone || ""} list="reel-rooms" className="field" placeholder="—" />
          </Field>
          <datalist id="reel-projects">
            {catalogs.projects.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <datalist id="reel-rooms">
            {catalogs.rooms.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
        </div>

        {types.length > 1 ? (
          <Field label="Формат">
            <select name="type_id" defaultValue={typeId} className="field">
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.title}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <input type="hidden" name="type_id" value={typeId} />
        )}

        <Field label="Заметка">
          <textarea name="notes" defaultValue={card?.notes || ""} className="field" placeholder="Видно в карточке ролика" />
        </Field>

        <div className="flex flex-wrap gap-2">
          <Toggle checked={readyForPlan} onChange={setReadyForPlan} label="Можно ставить в план" />
          <Toggle checked={pinned} onChange={setPinned} label="Закрепить сверху" />
          <Toggle checked={hidden} onChange={setHidden} label="Скрыть с сайта" />
        </div>
      </form>
    </Sheet>
  );
}
