"use client";

import * as React from "react";

type ToastItem = { id: string; title: string; description?: string };

const ToastContext = React.createContext<{
  push: (toast: Omit<ToastItem, "id">) => void;
} | null>(null);

export function ToastProvider({ children }: React.PropsWithChildren) {
  const [items, setItems] = React.useState<ToastItem[]>([]);

  const push = React.useCallback((toast: Omit<ToastItem, "id">) => {
    const id = crypto.randomUUID();
    // The same message again replaces the one on screen instead of piling up.
    setItems((prev) => [...prev.filter((t) => t.title !== toast.title || t.description !== toast.description), { ...toast, id }]);
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3000);
  }, []);

  // One object for good: a new one on every message would restart every effect that uses it.
  const value = React.useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-[calc(var(--tabbar-h)+16px+env(safe-area-inset-bottom))] left-1/2 z-[60] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2 md:bottom-6 md:left-auto md:right-6 md:translate-x-0">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-[22px] bg-[rgba(18,17,19,.88)] px-5 py-4 text-white shadow-[0_24px_60px_-16px_rgba(18,17,19,.6)] backdrop-blur-xl [animation:toastIn_.45s_var(--spring)_both]"
          >
            <div className="text-[14px] font-medium">{item.title}</div>
            {item.description ? <div className="mt-1 text-[13px] text-white/65">{item.description}</div> : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
