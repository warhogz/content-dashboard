"use client";

import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import { Check, Sparkles, Upload } from "lucide-react";
import { MediaOutletCard } from "@/components/media-outlet-card";
import { Chip, Field, FormBlock, Sheet } from "@/components/section-kit";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import { mediaAudienceTypes, mediaStatusColorMap, mediaStatusPresets, parseMediaOffer, statusColorLabels } from "@/lib/media";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { upsertMediaOutletAction } from "@/lib/supabase/media-actions";
import { BloggerStatusColor, MediaAudienceType, MediaOutletRow } from "@/lib/types";

type Draft = Record<
  | "name"
  | "logo_url"
  | "region"
  | "languages"
  | "founded_year"
  | "audience"
  | "audience_note"
  | "instagram_url"
  | "website_url"
  | "extra_url"
  | "formats"
  | "price"
  | "price_note"
  | "price_alt"
  | "price_alt_note"
  | "payment_terms"
  | "offer_until"
  | "open_questions"
  | "status"
  | "notes",
  string
> & { status_color: BloggerStatusColor; audience_type: MediaAudienceType };

function toDraft(outlet: MediaOutletRow | null): Draft {
  return {
    name: outlet?.name || "",
    logo_url: outlet?.logo_url || "",
    region: outlet?.region || "",
    languages: outlet?.languages || "",
    founded_year: outlet?.founded_year ? String(outlet.founded_year) : "",
    audience: outlet?.audience ? String(outlet.audience) : "",
    audience_type: outlet?.audience_type || "followers",
    audience_note: outlet?.audience_note || "",
    instagram_url: outlet?.instagram_url || "",
    website_url: outlet?.website_url || "",
    extra_url: outlet?.extra_url || "",
    formats: outlet?.formats || "",
    price: outlet?.price || "",
    price_note: outlet?.price_note || "",
    price_alt: outlet?.price_alt || "",
    price_alt_note: outlet?.price_alt_note || "",
    payment_terms: outlet?.payment_terms || "",
    offer_until: outlet?.offer_until || "",
    open_questions: outlet?.open_questions || "",
    status: outlet?.status || "",
    status_color: outlet?.status_color || "gray",
    notes: outlet?.notes || ""
  };
}

function toNumber(value: string) {
  const numeric = Number(value.replace(/[^\d]/g, ""));
  return numeric > 0 ? numeric : null;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function extensionFromMimeType(type: string) {
  switch (type) {
    case "image/webp":
      return "webp";
    case "image/png":
      return "png";
    case "image/avif":
      return "avif";
    default:
      return "jpg";
  }
}

export function AdminMediaEditor({
  open,
  onOpenChange,
  outlet,
  onSaved
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outlet: MediaOutletRow | null;
  onSaved?: () => void;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [draft, setDraft] = useState<Draft>(() => toDraft(outlet));
  const [pasteText, setPasteText] = useState("");

  useEffect(() => {
    setDraft(toDraft(outlet));
    setPasteText("");
  }, [outlet, open]);

  const set = <K extends keyof Draft>(key: K) => (value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const bind = (key: Exclude<keyof Draft, "status_color" | "audience_type">) => ({
    name: key,
    value: draft[key],
    onChange: (event: { target: { value: string } }) => set(key)(event.target.value)
  });

  const previewOutlet: MediaOutletRow = {
    id: outlet?.id || "preview",
    name: draft.name || "Название издания",
    logo_url: draft.logo_url || null,
    region: draft.region || null,
    languages: draft.languages || null,
    founded_year: toNumber(draft.founded_year),
    audience: toNumber(draft.audience),
    audience_type: draft.audience_type,
    audience_note: draft.audience_note || null,
    instagram_url: draft.instagram_url || null,
    website_url: draft.website_url || null,
    extra_url: draft.extra_url || null,
    formats: draft.formats || null,
    price: draft.price || null,
    price_note: draft.price_note || null,
    price_alt: draft.price_alt || null,
    price_alt_note: draft.price_alt_note || null,
    payment_terms: draft.payment_terms || null,
    offer_until: draft.offer_until || null,
    open_questions: draft.open_questions || null,
    status: draft.status || null,
    status_color: draft.status_color,
    notes: draft.notes || null
  };

  const applyPastedText = () => {
    const parsed = parseMediaOffer(pasteText);
    const entries = Object.entries(parsed).filter(([, value]) => value !== undefined && value !== null && value !== "");
    if (!entries.length) {
      toast.push({ title: "Ничего не распознано", description: "Заполни поля вручную." });
      return;
    }

    setDraft((current) => {
      const next = { ...current };
      for (const [key, value] of entries) {
        (next as Record<string, unknown>)[key] = String(value);
      }
      if (!current.status) {
        next.status = "Новое предложение";
        next.status_color = "blue";
      }
      return next;
    });
    toast.push({ title: `Заполнено полей: ${entries.length}`, description: "Проверь и поправь, если что-то распозналось не так." });
  };

  const uploadLogo = async (file: File) => {
    if (!supabase) {
      toast.push({ title: "Загрузка недоступна", description: "База не подключена. Вставь ссылку на логотип." });
      return;
    }

    const optimized = await optimizeImageForUpload(file, { maxDimension: 800, quality: 0.85 });
    const uploadFile = optimized.file;
    const path = `media/logo/${crypto.randomUUID()}.${extensionFromMimeType(uploadFile.type)}`;
    const { error } = await supabase.storage.from("thumbnails").upload(path, uploadFile, {
      upsert: true,
      contentType: uploadFile.type
    });

    if (error) {
      toast.push({ title: "Ошибка загрузки", description: error.message });
      return;
    }

    const { data } = supabase.storage.from("thumbnails").getPublicUrl(path);
    set("logo_url")(data.publicUrl);
    toast.push({
      title: "Логотип загружен",
      description: optimized.changed ? `Сжато: ${formatFileSize(optimized.originalSize)} → ${formatFileSize(optimized.optimizedSize)}` : undefined
    });
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData();
    formData.set("id", outlet?.id || "");
    for (const [key, value] of Object.entries(draft)) {
      formData.set(key, value);
    }

    startTransition(async () => {
      const result = await upsertMediaOutletAction(formData);
      if (!result.ok) {
        toast.push({ title: "Не сохранилось", description: result.message });
        return;
      }

      toast.push({ title: result.message });
      onOpenChange(false);
      onSaved?.();
    });
  }

  const input = "field";

  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      size="lg"
      title={outlet ? "Издание" : "Новое издание"}
      subtitle="Вставь ответ площадки — поля заполнятся сами"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button type="submit" form="media-editor" disabled={pending}>
            {pending ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <form id="media-editor" onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid min-w-0 gap-3">
          <FormBlock title="Быстрое заполнение" note="Скопируй сообщение с предложением целиком: ссылки, аудитория, цены, условия и срок разберутся сами.">
            <textarea className={`${input} min-h-32`} value={pasteText} onChange={(event) => setPasteText(event.target.value)} placeholder="Ответ от … — медиаплощадки о …" />
            <Button type="button" variant="accent" className="w-full sm:w-auto sm:justify-self-start" onClick={applyPastedText} disabled={!pasteText.trim()}>
              <Sparkles className="h-4 w-4" />
              Разобрать текст
            </Button>
          </FormBlock>

          <FormBlock title="Издание">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Название" className="sm:col-span-2">
                <input className={input} {...bind("name")} placeholder="ALJABERI Media UAE" required />
              </Field>
              <Field label="Регион">
                <input className={input} {...bind("region")} placeholder="UAE · Dubai" />
              </Field>
              <Field label="Языки">
                <input className={input} {...bind("languages")} placeholder="EN / AR" />
              </Field>
              <Field label="Работает с" hint="год">
                <input className={input} {...bind("founded_year")} inputMode="numeric" placeholder="2013" />
              </Field>
              <Field label="Аудитория" hint="число">
                <input className={input} {...bind("audience")} inputMode="numeric" placeholder="1900000" />
              </Field>
            </div>
            <Field label="Что это за число">
              <div className="flex flex-wrap gap-2">
                {mediaAudienceTypes.map((item) => (
                  <Chip key={item.value} active={draft.audience_type === item.value} onClick={() => set("audience_type")(item.value)}>
                    {item.label}
                  </Chip>
                ))}
              </div>
            </Field>
            <Field label="Комментарий к аудитории">
              <input className={input} {...bind("audience_note")} placeholder="Статистику охватов пока не прислали" />
            </Field>
          </FormBlock>

          <FormBlock title="Статус">
            <div className="flex flex-wrap gap-2">
              {mediaStatusPresets.map((preset) => (
                <Chip
                  key={preset.label}
                  active={draft.status === preset.label}
                  dot={mediaStatusColorMap[preset.color]}
                  onClick={() => setDraft((current) => ({ ...current, status: preset.label, status_color: preset.color }))}
                >
                  {preset.label}
                </Chip>
              ))}
            </div>
            <Field label="Или свой статус">
              <input className={input} {...bind("status")} placeholder="Ждём медиакит" />
            </Field>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(mediaStatusColorMap) as BloggerStatusColor[]).map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={statusColorLabels[color]}
                  title={statusColorLabels[color]}
                  aria-pressed={draft.status_color === color}
                  onClick={() => set("status_color")(color)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform duration-300 [transition-timing-function:var(--spring)] hover:scale-110"
                  style={{ borderColor: draft.status_color === color ? "var(--ink)" : "transparent" }}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: mediaStatusColorMap[color] }}>
                    {draft.status_color === color ? <Check className="h-3.5 w-3.5 text-white" /> : null}
                  </span>
                </button>
              ))}
            </div>
          </FormBlock>

          <FormBlock title="Предложение">
            <Field label="Что входит" hint="каждый пункт с новой строки">
              <textarea className={input} {...bind("formats")} placeholder={"1 рекламный Reel\n1 Stories бесплатно"} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Цена">
                <input className={input} {...bind("price")} placeholder="3 150 AED" />
              </Field>
              <Field label="Пояснение к цене">
                <input className={input} {...bind("price_note")} placeholder="≈ $858" />
              </Field>
              <Field label="Цена при условиях">
                <input className={input} {...bind("price_alt")} placeholder="2 250 AED" />
              </Field>
              <Field label="Какие условия">
                <input className={input} {...bind("price_alt_note")} placeholder="подписка, отметка, хештег" />
              </Field>
            </div>
            <Field label="Условия оплаты">
              <input className={input} {...bind("payment_terms")} placeholder="Предоплата 50%, остаток — до публикации" />
            </Field>
            <Field label="Предложение действует до">
              <input className={input} {...bind("offer_until")} type="date" />
            </Field>
            <Field label="Что нужно уточнить">
              <textarea className={input} {...bind("open_questions")} placeholder="Кто снимает Reel, сроки, права использования" />
            </Field>
          </FormBlock>

          <FormBlock title="Ссылки и логотип">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Instagram">
                <input className={input} {...bind("instagram_url")} inputMode="url" placeholder="https://instagram.com/…" />
              </Field>
              <Field label="Сайт">
                <input className={input} {...bind("website_url")} inputMode="url" placeholder="https://…" />
              </Field>
              <Field label="Другая ссылка" hint="Telegram, медиакит, YouTube" className="sm:col-span-2">
                <input className={input} {...bind("extra_url")} inputMode="url" placeholder="https://…" />
              </Field>
            </div>
            <Field label="Логотип">
              <div className="flex gap-2">
                <input className={input} {...bind("logo_url")} placeholder="Ссылка на логотип" />
                <span className="relative inline-flex h-[46px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[14px] bg-[var(--ink)] px-4 text-[14px] font-medium text-white transition active:scale-95">
                  <Upload className="h-4 w-4" />
                  Файл
                  <input type="file" accept="image/*" className="absolute inset-0 cursor-pointer opacity-0" onChange={(event) => event.target.files?.[0] && uploadLogo(event.target.files[0])} />
                </span>
              </div>
            </Field>
          </FormBlock>

          <FormBlock title="Заметки">
            <textarea className={input} {...bind("notes")} placeholder="Контакт менеджера, договорённости, история переписки" />
          </FormBlock>
        </div>

        <div className="hidden min-w-0 md:block">
          <div className="sticky top-0 space-y-3">
            <div className="flex items-center gap-2 pl-1 text-[12px] text-[var(--ink-soft)]"><span className="dot-live" />Так будет выглядеть</div>
            <MediaOutletCard outlet={previewOutlet} interactive={false} />
          </div>
        </div>
      </form>
    </Sheet>
  );
}
