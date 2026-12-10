"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** A read-only value with a «Скопировать» button. secret = shown as dots until «Показать». */
export function CopyField({ value, secret = false }: { value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!secret);

  const copy = () => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-[14px] bg-[rgba(18,17,19,.05)] px-3 py-2.5 font-mono text-[13px]">
        {shown ? value : `${value.slice(0, value.lastIndexOf("/") + 1)}${"•".repeat(16)}`}
      </code>
      {secret ? (
        <button type="button" className="chip shrink-0" onClick={() => setShown((v) => !v)}>
          <span className="sm:hidden">{shown ? "Скрыть" : "Ключ"}</span><span className="hidden sm:inline">{shown ? "Скрыть" : "Показать"}</span>
        </button>
      ) : null}
      <button type="button" className="chip shrink-0" data-active={copied} onClick={copy}>
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        <span className="hidden sm:inline">{copied ? "Скопировано" : "Скопировать"}</span>
      </button>
    </div>
  );
}
