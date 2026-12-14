"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BarChart3, ChevronLeft, ChevronRight, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { MAX_CARD_SHOTS, MAX_SHOT_BYTES, type CardShot, type CardShotKind } from "@/lib/card-shots";
import { shortDate } from "@/lib/reels";
import { cn } from "@/lib/utils";

/**
 * A screenshot made smaller for sending. The short side keeps enough pixels to read the numbers,
 * so a very long scrolling screenshot does not turn into a thin strip.
 */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const scale = Math.min(1, 1500 / Math.min(width, height), 15000 / Math.max(width, height), Math.sqrt(14_000_000 / (width * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const make = (type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    // Safari cannot write webp and silently gives a huge PNG instead.
    let blob = await make("image/webp", 0.9);
    if (blob?.type !== "image/webp") blob = await make("image/jpeg", 0.9);
    if (blob && blob.size > MAX_SHOT_BYTES) blob = await make("image/jpeg", 0.7);
    return blob ?? file;
  } catch {
    // A format this browser cannot open: the server tries.
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** «Статистика»: screenshots attached to a reel, post or carousel. Works without signing in, like the «Опубликован» mark. */
export function CardShots({ kind, id, className }: { kind: CardShotKind; id: string; className?: string }) {
  // Only `push`: the toast object itself is new on every message, and the list must not load again because of it.
  const { push } = useToast();
  const [shots, setShots] = useState<CardShot[]>([]);
  const [pending, setPending] = useState<{ key: string; url: string }[]>([]);
  const [openName, setOpenName] = useState<string | null>(null);
  const preview = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const address = `/api/card-shots?kind=${kind}&id=${encodeURIComponent(id)}`;

  useEffect(() => {
    const stop = new AbortController();
    fetch(address, { signal: stop.signal })
      .then(async (response) => {
        const data = (await response.json()) as { shots?: CardShot[]; preview?: boolean; error?: string };
        if (!response.ok || !data.shots) throw new Error(data.error);
        preview.current = Boolean(data.preview);
        // A screenshot added before the list arrived stays.
        setShots((now) => [...data.shots!, ...now.filter((shot) => !data.shots!.some((item) => item.name === shot.name))]);
      })
      .catch(() => {
        if (!stop.signal.aborted) push({ title: "Скрины статистики не загрузились", description: "Проверь интернет и открой карточку ещё раз." });
      });
    return () => stop.abort();
  }, [address, push]);

  const add = useCallback(
    async (files: File[]) => {
      const images = files.filter((file) => file.type.startsWith("image/") || /\.(png|jpe?g|webp|heic|heif)$/i.test(file.name));
      if (!images.length) return;
      const free = MAX_CARD_SHOTS - shots.length - pending.length;
      if (images.length > free) push({ title: `В карточку помещается ${MAX_CARD_SHOTS} скринов`, description: free > 0 ? `Добавлю первые ${free}.` : "Удали ненужный и попробуй ещё раз." });
      const queue = images.slice(0, Math.max(0, free)).map((file) => ({ file, key: crypto.randomUUID(), url: URL.createObjectURL(file) }));
      if (!queue.length) return;
      setPending((now) => [...now, ...queue.map(({ key, url }) => ({ key, url }))]);

      let saved = 0;
      // One by one: the order stays the same and a slow phone connection is not choked.
      for (const { file, key, url } of queue) {
        let keepUrl = false;
        try {
          const blob = await shrink(file);
          if (preview.current) {
            keepUrl = true;
            setShots((now) => [...now, { name: key, added_at: new Date().toISOString(), url, small: url }]);
          } else {
            if (blob.size > MAX_SHOT_BYTES) throw new Error("Картинка слишком большая");
            const response = await fetch(address, { method: "POST", headers: { "Content-Type": blob.type || "application/octet-stream" }, body: blob });
            const data = (await response.json().catch(() => ({}))) as { shot?: CardShot; error?: string };
            if (!response.ok || !data.shot) throw new Error(data.error || "Проверь интернет и попробуй ещё раз.");
            setShots((now) => [...now, data.shot!]);
          }
          saved += 1;
        } catch (error) {
          const message = error instanceof Error && !(error instanceof TypeError) ? error.message : "Проверь интернет и попробуй ещё раз.";
          push({ title: "Скрин не добавился", description: message });
        } finally {
          setPending((now) => now.filter((item) => item.key !== key));
          if (!keepUrl) URL.revokeObjectURL(url);
        }
      }
      if (saved) push({ title: saved === 1 ? "Скрин добавлен" : `Добавлено скринов: ${saved}`, description: preview.current ? "Локальный просмотр: в базу не сохраняется" : undefined });
    },
    [address, pending.length, shots.length, push]
  );

  // On a computer a screenshot can be pasted straight into the opened card (Ctrl+V).
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith("image/"));
      if (!files.length) return;
      event.preventDefault();
      void add(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [add]);

  const remove = async (name: string) => {
    const index = shots.findIndex((shot) => shot.name === name);
    const shot = shots[index];
    if (!shot) return;
    const rest = shots.filter((item) => item.name !== name);
    setShots(rest);
    setOpenName(rest[Math.min(index, rest.length - 1)]?.name ?? null);
    if (preview.current) return;
    try {
      const response = await fetch(`${address}&name=${encodeURIComponent(name)}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      push({ title: "Скрин удалён" });
    } catch {
      setShots((now) => [...now, shot].sort((a, b) => a.added_at.localeCompare(b.added_at)));
      push({ title: "Скрин не удалился", description: "Проверь интернет и попробуй ещё раз." });
    }
  };

  // On a phone the block can be below the edge: bring the new screenshots into view.
  const loading = pending.length > 0;
  useEffect(() => {
    if (loading) box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [loading]);

  const empty = !shots.length && !pending.length;
  const choose = () => input.current?.click();

  return (
    <div ref={box} className={className}>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void add(files);
        }}
      />

      {empty ? (
        <button
          type="button"
          onClick={choose}
          className="flex h-12 w-full min-w-0 items-center gap-2.5 rounded-full pl-4 pr-1.5 text-left text-[14px] font-[450] text-[var(--ink-soft)] shadow-[inset_0_0_0_1px_var(--hair)] transition hover:bg-white hover:text-[var(--ink)] active:scale-[.99]"
        >
          <BarChart3 className="h-[17px] w-[17px] shrink-0" />
          <span className="min-w-0 flex-1 truncate">Добавить скрин статистики</span>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(18,17,19,.05)]">
            <Plus className="h-4 w-4" />
          </span>
        </button>
      ) : (
        <div className="rounded-[24px] bg-white p-3 shadow-[inset_0_0_0_1px_var(--hair)]">
          <div className="flex items-center gap-2 px-1 pb-2.5 text-[14px] font-medium">
            <BarChart3 className="h-[17px] w-[17px] shrink-0 text-[var(--ink-soft)]" />
            Статистика
            <span className="font-normal text-[var(--ink-soft)]">{shots.length + pending.length}</span>
          </div>
          <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3">
            {shots.map((shot) => (
              <button key={shot.name} type="button" onClick={() => setOpenName(shot.name)} aria-label={`Открыть скрин от ${shortDate(shot.added_at)}`} className="group w-[84px] shrink-0 text-left transition active:scale-95">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shot.small} alt="" draggable={false} className="aspect-[3/4] w-full rounded-[14px] bg-[var(--paper-deep)] border border-[var(--hair-strong)] object-cover object-left-top transition group-hover:brightness-95" />
                <span className="mt-1 block truncate px-0.5 text-[11px] text-[var(--ink-soft)]">{shortDate(shot.added_at)}</span>
              </button>
            ))}
            {pending.map((item) => (
              <div key={item.key} className="w-[84px] shrink-0" aria-label="Загружается">
                <div className="relative overflow-hidden rounded-[14px] border border-[var(--hair-strong)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt="" className="aspect-[3/4] w-full bg-[var(--paper-deep)] object-cover object-left-top opacity-50" />
                  <LoaderCircle className="absolute left-1/2 top-1/2 -ml-2.5 -mt-2.5 h-5 w-5 animate-spin" />
                </div>
                <span className="mt-1 block truncate px-0.5 text-[11px] text-[var(--ink-soft)]">загружаю</span>
              </div>
            ))}
            {shots.length + pending.length < MAX_CARD_SHOTS ? (
              <button
                type="button"
                onClick={choose}
                aria-label="Добавить ещё скрин статистики"
                className="grid aspect-[3/4] w-[84px] shrink-0 place-items-center self-start rounded-[14px] bg-[rgba(18,17,19,.04)] text-[var(--ink-soft)] transition hover:bg-[rgba(18,17,19,.08)] hover:text-[var(--ink)] active:scale-95"
              >
                <span className="flex flex-col items-center gap-1 text-[11px]">
                  <Plus className="h-5 w-5" strokeWidth={1.7} />
                  Ещё
                </span>
              </button>
            ) : null}
          </div>
        </div>
      )}

      {openName ? <ShotViewer shots={shots} name={openName} onClose={() => setOpenName(null)} onRemove={remove} /> : null}
    </div>
  );
}

/** Screenshots on the whole screen: swipe between them, tap to enlarge. */
function ShotViewer({ shots, name, onClose, onRemove }: { shots: CardShot[]; name: string; onClose: () => void; onRemove: (name: string) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(() => Math.max(0, shots.findIndex((shot) => shot.name === name)));
  const [large, setLarge] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const current = shots[Math.min(index, shots.length - 1)];
  const last = shots.length - 1;

  const go = useCallback(
    (next: number, smooth = true) => {
      const box = track.current;
      if (!box || next < 0 || next > last) return;
      box.scrollTo({ left: next * box.clientWidth, behavior: smooth ? "smooth" : "auto" });
    },
    [last]
  );

  // Opens at the tapped screenshot; after a delete, at its neighbour.
  useEffect(() => {
    const at = Math.max(0, shots.findIndex((shot) => shot.name === name));
    setIndex(at);
    go(at, false);
  }, [name, shots, go]);

  useEffect(() => {
    if (confirming) return;
    // Caught first, so Escape closes only this window and not the card under it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft") go(index - 1);
      else if (event.key === "ArrowRight") go(index + 1);
      else return;
      event.stopPropagation();
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [confirming, go, index, onClose]);

  if (!current) return null;
  const round = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[.14] text-white transition hover:bg-white/25 active:scale-90";

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-[rgba(12,11,13,.96)] [animation:fadeIn_.2s_ease_both]" role="dialog" aria-modal="true" aria-label="Скрин статистики">
      <div className="flex items-center gap-2 px-3 pb-2" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <div className="min-w-0 flex-1 pl-2 text-[14px] text-white">
          {shortDate(current.added_at)}
          {shots.length > 1 ? <span className="text-white/60"> · {index + 1} из {shots.length}</span> : null}
        </div>
        <button type="button" onClick={() => setConfirming(true)} className={round} aria-label="Удалить скрин" title="Удалить">
          <Trash2 className="h-[18px] w-[18px]" />
        </button>
        <button type="button" onClick={onClose} className={round} aria-label="Закрыть скрин" title="Закрыть">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={track}
          onScroll={(event) => {
            const box = event.currentTarget;
            const at = Math.round(box.scrollLeft / Math.max(1, box.clientWidth));
            if (at !== index) {
              setIndex(at);
              setLarge(false);
            }
          }}
          className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain"
        >
          {shots.map((shot, at) => {
            const zoomed = large && at === index;
            return (
              <div key={shot.name} className={cn("h-full w-full shrink-0 snap-center snap-always overscroll-contain px-2", zoomed ? "overflow-y-auto" : "flex items-center justify-center")} style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shot.url}
                  alt={`Статистика, ${shortDate(shot.added_at)}`}
                  loading={Math.abs(at - index) <= 1 ? "eager" : "lazy"}
                  onClick={() => setLarge((value) => !value)}
                  className={cn("mx-auto rounded-[12px]", zoomed ? "h-auto w-full max-w-[900px] cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in object-contain")}
                />
              </div>
            );
          })}
        </div>
        {index > 0 ? (
          <button type="button" onClick={() => go(index - 1)} className={cn(round, "absolute left-4 top-1/2 -mt-6 hidden sm:grid")} aria-label="Предыдущий скрин">
            <ChevronLeft className="h-5 w-5" />
          </button>
        ) : null}
        {index < last ? (
          <button type="button" onClick={() => go(index + 1)} className={cn(round, "absolute right-4 top-1/2 -mt-6 hidden sm:grid")} aria-label="Следующий скрин">
            <ChevronRight className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Удалить этот скрин?"
        description="Он пропадёт из карточки насовсем."
        confirmLabel="Удалить"
        onConfirm={() => {
          setConfirming(false);
          onRemove(current.name);
        }}
      />
    </div>,
    document.body
  );
}
