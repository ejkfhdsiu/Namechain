"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type UseMetaMaskState = {
  provider: any | undefined;
  chainId: number | undefined;
  accounts: string[] | undefined;
  isConnected: boolean;
  connect: () => void;
  error: Error | undefined;
};

const Ctx = createContext<UseMetaMaskState | undefined>(undefined);

export function MetaMaskProvider({ children }: { children: React.ReactNode }) {
  const [provider, setProvider] = useState<any | undefined>(undefined);
  const [chainId, setChainId] = useState<number | undefined>(undefined);
  const [accounts, setAccounts] = useState<string[] | undefined>(undefined);
  const [error, setError] = useState<Error | undefined>(undefined);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // @ts-expect-error
    const p = window.ethereum;
    if (!p) return;
    setProvider(p);
    p.request({ method: "eth_chainId" }).then((cid: string) => setChainId(parseInt(cid, 16))).catch(() => {});
    p.request({ method: "eth_accounts" }).then((a: string[]) => setAccounts(a)).catch(() => {});
    const onChainChanged = (cid: string) => setChainId(parseInt(cid, 16));
    const onAccountsChanged = (a: string[]) => setAccounts(a);
    p.on?.("chainChanged", onChainChanged);
    p.on?.("accountsChanged", onAccountsChanged);
    return () => {
      p.removeListener?.("chainChanged", onChainChanged);
      p.removeListener?.("accountsChanged", onAccountsChanged);
    };
  }, []);

  const connect = useCallback(() => {
    if (!provider) return;
    provider.request({ method: "eth_requestAccounts" }).then((a: string[]) => setAccounts(a)).catch((e: Error) => setError(e));
  }, [provider]);

  const value = useMemo<UseMetaMaskState>(() => ({
    provider,
    chainId,
    accounts,
    isConnected: Boolean(provider && accounts && accounts.length > 0),
    connect,
    error,
  }), [provider, chainId, accounts, connect, error]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMetaMask() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMetaMask must be used within MetaMaskProvider");
  return v;
}



