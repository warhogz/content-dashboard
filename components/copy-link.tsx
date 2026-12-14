"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/** «Ссылка»: copies an address of this site. `path` starts with "/". */
export function CopyLinkButton({ path, message, label = "Ссылка", title, className }: { path: string; message: string; label?: string; title?: string; className?: string }) {
  const { push } = useToast();
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    const url = new URL(path, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // No access to the clipboard (an old browser or an in-app one): the link can be copied by hand.
      window.prompt("Скопируй ссылку:", url);
      return;
    }
    setDone(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDone(false), 2000);
    push({ title: message, description: url.replace(/^https?:\/\//, "") });
  };

  return (
    <button type="button" onClick={copy} title={title ?? "Скопировать ссылку"} aria-label={title ?? "Скопировать ссылку"} className={cn("inline-flex items-center justify-center gap-1.5 rounded-full font-medium", className, done && "!text-[var(--pub)]")}>
      <span key={String(done)} className="[animation:popIn_.35s_var(--spring)_both]">
        {done ? <Check className="h-4 w-4" strokeWidth={2.4} /> : <Link2 className="h-4 w-4" strokeWidth={1.8} />}
      </span>
      {label ? <span>{label}</span> : null}
    </button>
  );
}
