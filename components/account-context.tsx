"use client";

import { createContext, useCallback, useContext, useState } from "react";
import type { ProjectKey } from "@/lib/types";

import { ACCOUNT_COOKIE } from "@/lib/account";

// Which Instagram account the content pages show: LA (main) or Mena.

export const ACCOUNT_LABEL: Record<ProjectKey, string> = { main: "LA", mena: "Mena" };

const AccountContext = createContext<{ account: ProjectKey; setAccount: (value: ProjectKey) => void } | null>(null);

export function AccountProvider({ initial, children }: { initial: ProjectKey; children: React.ReactNode }) {
  const [account, setAccountState] = useState<ProjectKey>(initial);

  const setAccount = useCallback((value: ProjectKey) => {
    setAccountState(value);
    document.cookie = `${ACCOUNT_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  return <AccountContext.Provider value={{ account, setAccount }}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const value = useContext(AccountContext);
  if (!value) return { account: "main" as ProjectKey, setAccount: () => undefined };
  return value;
}

export function AccountSwitch({ className = "" }: { className?: string }) {
  const { account, setAccount } = useAccount();
  return (
    <div className={`inline-flex rounded-full border border-[var(--hair)] bg-white p-[3px] ${className}`} role="radiogroup" aria-label="Аккаунт">
      {(["main", "mena"] as ProjectKey[]).map((key) => {
        const active = key === account;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setAccount(key)}
            className="h-8 min-w-[52px] rounded-full px-3 text-[13px] font-bold tracking-wide transition"
            style={{ background: active ? "var(--ink)" : "transparent", color: active ? "#fff" : "var(--ink-soft)" }}
          >
            {ACCOUNT_LABEL[key]}
          </button>
        );
      })}
    </div>
  );
}
