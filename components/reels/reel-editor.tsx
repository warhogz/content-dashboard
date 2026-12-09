"use client";

import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { ImagePlus, Sparkles, X } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ReelCover } from "@/components/reels/reel-card";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { upsertCardAction } from "@/lib/supabase/card-actions";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import { cleanRefUrl, isReelType, READY_STATUS_SLUG, TRIAL_STATUS_SLUG } from "@/lib/reels";
import { calendarDay, todayIso } from "@/lib/time";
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

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string }) {
  return (
    <div role="presentation" onClick={() => onChange(!checked)} className="flex cursor-pointer select-none items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {hint ? <span className="block text-[12px] text-[var(--ink-soft)]">{hint}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="switch"
        onClick={(event) => {
          event.stopPropagation();
          onChange(!checked);
        }}
      />
    </div>
  );
}

function Segmented<T extends string | boolean>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <div className="seg grid w-full" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button key={String(option.value)} type="button" data-active={value === option.value} onClick={() => onChange(option.value)} className="!h-10 justify-center !px-2 text-center leading-[1.1]">
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ReelEditor({
  open,
  card,
  account,
  statuses,
  types,
  catalogs,
  defaultFormat = "reel",
  onClose,
  onSaved
}: {
  open: boolean;
  card: ContentCard | null;
  account: ProjectKey;
  statuses: StatusRow[];
  types: CardTypeRow[];
  catalogs: PlanMetadataCatalogs;
  /** Format of a new card: a reel (Reels section) or «Карусель или пост» (Carousels section). */
  defaultFormat?: "reel" | "post";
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
  // Publish date (YYYY-MM-DD in the app's time zone). Empty = not published yet.
  const originalPublishedDay = card?.published_at ? calendarDay(card.published_at)?.iso ?? "" : "";
  const [publishedDay, setPublishedDay] = useState(originalPublishedDay);
  const [uploading, setUploading] = useState(false);

  // Three formats: «Рилс», «YouTube» (shown in Reels) and «Карусель или пост» (shown in Carousels, at the bottom).
  // Old Post cards count as «Карусель или пост»; a card with another old format keeps it as an extra choice.
  const formats = useMemo(() => {
    const current = card ? types.find((type) => type.id === card.type_id) : undefined;
    const reels = types.find((type) => type.slug === "reels");
    const youtube = types.find((type) => type.slug === "youtube");
    const post = current && !isReelType(current) ? current : types.find((type) => type.slug === "carousel") ?? types.find((type) => type.slug === "post");
    const list = [
      reels ? { value: reels.id, label: "Рилс" } : null,
      youtube ? { value: youtube.id, label: "YouTube" } : null,
      post ? { value: post.id, label: "Карусель или пост" } : null
    ].filter((item): item is { value: string; label: string } => Boolean(item));
    if (current && !list.some((item) => item.value === current.id)) list.push({ value: current.id, label: current.title });
    return { list, postId: post?.id };
  }, [card, types]);
  const [typeId, setTypeId] = useState(
    card?.type_id || (defaultFormat === "post" ? formats.postId : undefined) || types.find((type) => type.slug === "reels")?.id || types[0]?.id || ""
  );
  const isPost = !isReelType(types.find((type) => type.id === typeId));
  const wasPost = card ? !isReelType(types.find((type) => type.id === card.type_id)) : defaultFormat === "post";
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
    // Posts and carousels have no trial mode.
    const chosenStatus = statusId(trial && !isPost ? TRIAL_STATUS_SLUG : READY_STATUS_SLUG) || card?.status_id || statuses[0]?.id || "";
    form.set("status_id", chosenStatus);
    form.set("type_id", typeId);
    form.set("project_key", projectKey);
    form.set("thumbnail_url", thumbnail);
    form.set("ref_url", cleanRefUrl(ref));
    if (readyForPlan) form.set("ready_for_plan", "on");
    if (hidden) form.set("is_hidden", "on");
    if (pinned) form.set("is_pinned", "on");
    // Unchanged day keeps the exact moment; a new day is saved at midday UTC, so it reads as that day everywhere.
    if (publishedDay !== originalPublishedDay) form.set("published_at", publishedDay ? `${publishedDay}T12:00:00.000Z` : "");

    startTransition(async () => {
      const result = await upsertCardAction(form);
      if (!result.ok) {
        toast.push({ title: "Не сохранилось", description: result.message });
        return;
      }
      const moved = isPost !== wasPost;
      toast.push({
        title: card ? "Сохранено" : isPost ? "Пост добавлен" : "Ролик добавлен",
        description: moved ? (isPost ? "Теперь он в разделе «Карусели», внизу" : "Теперь он в разделе «Рилс»") : undefined
      });
      onSaved();
    });
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={wasPost ? (card ? "Пост или карусель" : "Новый пост или карусель") : card ? "Редактировать ролик" : "Новый ролик"}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            Отмена
          </Button>
          <Button size="lg" variant="accent" className="flex-[2]" type="submit" form="reel-editor" disabled={pending || uploading}>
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
          <button type="button" onClick={() => fileInput.current?.click()} className="group relative w-[104px] shrink-0 overflow-hidden rounded-[18px] shadow-[var(--shadow-1)] transition-transform hover:scale-[1.02]" title="Загрузить обложку">
            <ReelCover src={thumbnail} alt="Обложка" className="aspect-[3/4] w-full" />
            <span className="frost absolute inset-x-1.5 bottom-1.5 flex items-center justify-center gap-1 rounded-[10px] py-1 text-[11px] font-medium">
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
              <span className="inline-flex items-center gap-1 font-medium text-[var(--wine)]">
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

        {formats.list.length > 1 ? (
          <Field
            label="Формат"
            hint={isPost !== wasPost ? (isPost ? "После сохранения карточка переедет в раздел «Карусели», вниз" : "После сохранения карточка переедет в раздел «Рилс»") : undefined}
          >
            <Segmented value={typeId} onChange={setTypeId} options={formats.list} />
          </Field>
        ) : null}

        <div className={isPost ? "grid gap-3" : "grid grid-cols-2 gap-3"}>
          <Field label="Аккаунт">
            <Segmented value={projectKey} onChange={setProjectKey} options={(["main", "mena"] as ProjectKey[]).map((key) => ({ value: key, label: ACCOUNT_LABEL[key] }))} />
          </Field>
          {!isPost ? (
            <Field label="Статус">
              <Segmented
                value={trial}
                onChange={setTrial}
                options={[
                  { value: false, label: "Готов" },
                  { value: true, label: "Пробный" }
                ]}
              />
            </Field>
          ) : null}
        </div>

        <Field
          label={trial && !isPost ? "Дата, когда выложили пробно" : "Дата публикации"}
          hint={publishedDay ? "Можно поменять, если отметили не в тот день" : isPost ? "Пусто — ещё не выложен" : "Пусто — ролик ещё не выложен"}
        >
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={publishedDay}
              max={todayIso()}
              onChange={(event) => setPublishedDay(event.target.value)}
              className="field min-w-0 flex-1"
            />
            {!publishedDay ? (
              <button type="button" onClick={() => setPublishedDay(todayIso())} className="chip h-11 shrink-0 px-4">
                Сегодня
              </button>
            ) : (
              <button type="button" onClick={() => setPublishedDay("")} aria-label="Убрать дату" title="Убрать дату — ролик станет «не выложен»" className="chip grid h-11 w-11 shrink-0 place-items-center !px-0">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </Field>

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

        <Field label="Заметка">
          <textarea name="notes" defaultValue={card?.notes || ""} className="field" placeholder="Видно в карточке ролика" />
        </Field>

        <div className="divide-y divide-[var(--hair)] overflow-hidden rounded-[20px] bg-white shadow-[inset_0_0_0_1px_var(--hair)]">
          <Toggle checked={readyForPlan} onChange={setReadyForPlan} label="Можно ставить в план" hint="Появится в библиотеке плана" />
          <Toggle checked={pinned} onChange={setPinned} label="Закрепить сверху" hint="Будет первым в ленте" />
          <Toggle checked={hidden} onChange={setHidden} label="Скрыть с сайта" hint="Видно только в режиме правки" />
        </div>
      </form>
    </Sheet>
  );
}
