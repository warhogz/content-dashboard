"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ProjectKey } from "@/lib/types";

import { ACCOUNT_COOKIE } from "@/lib/account";
import { ACCOUNT_PARAM, accountFromParam, accountToParam } from "@/lib/sections";

// Which Instagram account the content pages show: LA (main) or Mena.

export const ACCOUNT_LABEL: Record<ProjectKey, string> = { main: "LA", mena: "Mena" };

const AccountContext = createContext<{ account: ProjectKey; setAccount: (value: ProjectKey) => void } | null>(null);

function remember(value: ProjectKey) {
  document.cookie = `${ACCOUNT_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function AccountProvider({ initial, children }: { initial: ProjectKey; children: React.ReactNode }) {
  // A link with ?account= opens the account it was made for, whatever this phone showed last.
  const linked = accountFromParam(useSearchParams().get(ACCOUNT_PARAM));
  const [account, setAccountState] = useState<ProjectKey>(linked ?? initial);
  const [seen, setSeen] = useState(linked);
  if (linked !== seen) {
    setSeen(linked);
    if (linked) setAccountState(linked);
  }
  useEffect(() => {
    if (linked) remember(linked);
  }, [linked]);

  const setAccount = useCallback((value: ProjectKey) => {
    setAccountState(value);
    remember(value);
    const url = new URL(window.location.href);
    if (url.searchParams.has(ACCOUNT_PARAM)) {
      url.searchParams.set(ACCOUNT_PARAM, accountToParam(value));
      window.history.replaceState(null, "", url);
    }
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
    <div className={`seg ${className}`} role="radiogroup" aria-label="Аккаунт">
      {(["main", "mena"] as ProjectKey[]).map((key) => {
        const active = key === account;
        return (
          <button key={key} type="button" role="radio" aria-checked={active} data-active={active} onClick={() => setAccount(key)} className="!h-8 !min-w-[48px] md:!h-9 md:!min-w-[52px]">
            {ACCOUNT_LABEL[key]}
          </button>
        );
      })}
    </div>
  );
}
