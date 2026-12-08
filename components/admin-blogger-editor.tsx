"use client";

import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import { Check, Upload } from "lucide-react";
import { BloggerCard } from "@/components/blogger-card";
import { Field, FormBlock, Segmented, Sheet } from "@/components/section-kit";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { mediaStatusColorMap, statusColorLabels } from "@/lib/media";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { upsertBloggerAction } from "@/lib/supabase/blogger-actions";
import { BloggerMaterialType, BloggerRow, BloggerStatusColor } from "@/lib/types";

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
    case "image/jpeg":
      return "jpg";
    case "image/avif":
      return "avif";
    default:
      return "jpg";
  }
}

export function AdminBloggerEditor({
  open,
  onOpenChange,
  blogger,
  onSaved
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blogger: BloggerRow | null;
  onSaved?: () => void;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [avatarUrl, setAvatarUrl] = useState(blogger?.avatar_url || "");
  const [displayName, setDisplayName] = useState(blogger?.display_name || "");
  const [username, setUsername] = useState(blogger?.username || "");
  const [followers, setFollowers] = useState(blogger?.followers ? String(blogger.followers) : "");
  const [price, setPrice] = useState(blogger?.price || "");
  const [priceDescription, setPriceDescription] = useState(blogger?.price_description || "");
  const [status, setStatus] = useState(blogger?.status || "");
  const [statusColor, setStatusColor] = useState<BloggerStatusColor>(blogger?.status_color || "gray");
  const [notes, setNotes] = useState(blogger?.notes || "");
  const [instagramUrl, setInstagramUrl] = useState(blogger?.instagram_url || "");
  const [materialType, setMaterialType] = useState<BloggerMaterialType>(blogger?.material_type || "none");
  const [materialUrl, setMaterialUrl] = useState(blogger?.material_url || "");

  useEffect(() => {
    setAvatarUrl(blogger?.avatar_url || "");
    setDisplayName(blogger?.display_name || "");
    setUsername(blogger?.username || "");
    setFollowers(blogger?.followers ? String(blogger.followers) : "");
    setPrice(blogger?.price || "");
    setPriceDescription(blogger?.price_description || "");
    setStatus(blogger?.status || "");
    setStatusColor(blogger?.status_color || "gray");
    setNotes(blogger?.notes || "");
    setInstagramUrl(blogger?.instagram_url || "");
    setMaterialType(blogger?.material_type || "none");
    setMaterialUrl(blogger?.material_url || "");
  }, [blogger, open]);

  const previewBlogger: BloggerRow = {
    id: blogger?.id || "preview",
    display_name: displayName || "Имя блогера",
    username: username || null,
    avatar_url: avatarUrl || null,
    followers: followers ? Number(followers.replace(/[^\d]/g, "")) || null : null,
    price: price || null,
    price_description: priceDescription || null,
    status: status || null,
    status_color: statusColor,
    notes: notes || null,
    instagram_url: instagramUrl || null,
    material_type: materialType,
    material_url: materialType === "none" ? null : materialUrl || null
  };

  const uploadImage = async (file: File) => {
    if (!supabase) {
      toast.push({ title: "Загрузка недоступна", description: "База не подключена. Вставь ссылку на фото." });
      return;
    }

    const optimized = await optimizeImageForUpload(file, { maxDimension: 1600, quality: 0.82 });
    const uploadFile = optimized.file;
    const ext = extensionFromMimeType(uploadFile.type);
    const path = `bloggers/avatar/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("thumbnails").upload(path, uploadFile, {
      upsert: true,
      contentType: uploadFile.type
    });

    if (error) {
      toast.push({ title: "Ошибка загрузки", description: error.message });
      return;
    }

    const { data } = supabase.storage.from("thumbnails").getPublicUrl(path);
    setAvatarUrl(data.publicUrl);

    toast.push({
      title: "Фото загружено",
      description: optimized.changed ? `Сжато: ${formatFileSize(optimized.originalSize)} → ${formatFileSize(optimized.optimizedSize)}` : undefined
    });
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("avatar_url", avatarUrl);
    formData.set("status_color", statusColor);
    formData.set("material_type", materialType);
    formData.set("material_url", materialType === "none" ? "" : materialUrl);

    startTransition(async () => {
      const result = await upsertBloggerAction(formData);
      if (!result.ok) {
        toast.push({ title: "Не сохранилось", description: result.message });
        return;
      }

      toast.push({ title: result.message });
      onOpenChange(false);
      onSaved?.();
    });
  }

  const colorDots = (Object.keys(mediaStatusColorMap) as BloggerStatusColor[]).map((color) => (
    <button
      key={color}
      type="button"
      aria-label={statusColorLabels[color]}
      title={statusColorLabels[color]}
      aria-pressed={statusColor === color}
      onClick={() => setStatusColor(color)}
      className="flex h-10 w-10 items-center justify-center rounded-full border-2 transition-transform duration-300 [transition-timing-function:var(--spring)] hover:scale-110"
      style={{ borderColor: statusColor === color ? "var(--ink)" : "transparent" }}
    >
      <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: mediaStatusColorMap[color] }}>
        {statusColor === color ? <Check className="h-3.5 w-3.5 text-white" /> : null}
      </span>
    </button>
  ));

  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      size="lg"
      title={blogger ? "Блогер" : "Новый блогер"}
      subtitle={<><span className="md:hidden">Имя, охват, цена и статус переговоров</span><span className="hidden md:inline">Справа видно, как будет выглядеть карточка</span></>}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button type="submit" form="blogger-editor" disabled={pending}>
            {pending ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <form id="blogger-editor" onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
        <input type="hidden" name="id" defaultValue={blogger?.id || ""} />
        <input type="hidden" name="avatar_url" value={avatarUrl} />
        <input type="hidden" name="status_color" value={statusColor} />
        <input type="hidden" name="material_type" value={materialType} />
        <input type="hidden" name="material_url" value={materialType === "none" ? "" : materialUrl} />

        <div className="grid min-w-0 gap-3">
          <FormBlock title="Профиль">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Имя" className="sm:col-span-2">
                <input className="field" name="display_name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Имя блогера" required />
              </Field>
              <Field label="Username">
                <input className="field" name="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="@username" autoCapitalize="off" />
              </Field>
              <Field label="Подписчики" hint="число">
                <input className="field" name="followers" inputMode="numeric" value={followers} onChange={(event) => setFollowers(event.target.value)} placeholder="165000" />
              </Field>
              <Field label="Ссылка на Instagram" className="sm:col-span-2">
                <input className="field" name="instagram_url" inputMode="url" value={instagramUrl} onChange={(event) => setInstagramUrl(event.target.value)} placeholder="https://instagram.com/…" />
              </Field>
            </div>
          </FormBlock>

          <FormBlock title="Статус">
            <Field label="Текст статуса">
              <input className="field" name="status" value={status} onChange={(event) => setStatus(event.target.value)} placeholder="Ждёт ответа / Переговоры / Готов к работе" />
            </Field>
            <div className="flex flex-wrap gap-1">{colorDots}</div>
          </FormBlock>

          <FormBlock title="Цена">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Цена">
                <input className="field" name="price" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="4 000 $" />
              </Field>
              <Field label="За что">
                <input className="field" name="price_description" value={priceDescription} onChange={(event) => setPriceDescription(event.target.value)} placeholder="за Reels / за интеграцию" />
              </Field>
            </div>
          </FormBlock>

          <FormBlock title="Материал">
            <Segmented
              value={materialType}
              onChange={setMaterialType}
              options={[
                { value: "script", label: "Сценарий" },
                { value: "video", label: "Видео" },
                { value: "none", label: "Нет" }
              ]}
            />
            {materialType !== "none" ? (
              <Field label={materialType === "video" ? "Ссылка на видео" : "Ссылка на сценарий"}>
                <input className="field" inputMode="url" value={materialUrl} onChange={(event) => setMaterialUrl(event.target.value)} placeholder="https://" />
              </Field>
            ) : null}
          </FormBlock>

          <FormBlock title="Заметки">
            <textarea className="field" name="notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Переговоры, сроки, договорённости" />
          </FormBlock>

          <FormBlock title="Фото">
            <div className="flex gap-2">
              <input className="field" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="Ссылка на фото" />
              <label className="inline-flex h-[46px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[14px] bg-[var(--ink)] px-4 text-[14px] font-medium text-white transition active:scale-95">
                <Upload className="h-4 w-4" />
                Файл
                <input type="file" accept="image/*" className="hidden" onChange={(event) => event.target.files?.[0] && uploadImage(event.target.files[0])} />
              </label>
            </div>
          </FormBlock>
        </div>

        <div className="hidden min-w-0 md:block">
          <div className="sticky top-0 space-y-3">
            <div className="flex items-center gap-2 pl-1 text-[12px] text-[var(--ink-soft)]"><span className="dot-live" />Так будет выглядеть</div>
            <BloggerCard blogger={previewBlogger} />
          </div>
        </div>
      </form>
    </Sheet>
  );
}
