"use client";

import { ethers } from "ethers";
import { createContext, ReactNode, RefObject, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useMetaMask } from "./useMetaMaskProvider";

export interface UseMetaMaskEthersSignerState {
  provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  accounts: string[] | undefined;
  isConnected: boolean;
  error: Error | undefined;
  connect: () => void;
  sameChain: RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: RefObject<(ethersSigner: ethers.JsonRpcSigner | undefined) => boolean>;
  ethersBrowserProvider: ethers.BrowserProvider | undefined;
  ethersReadonlyProvider: ethers.AbstractProvider | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  initialMockChains: Readonly<Record<number, string>> | undefined;
}

function useMetaMaskEthersSignerInternal(parameters: { initialMockChains?: Readonly<Record<number, string>> }): UseMetaMaskEthersSignerState {
  const { initialMockChains } = parameters;
  const { provider, chainId, accounts, isConnected, connect, error } = useMetaMask();
  const [ethersSigner, setEthersSigner] = useState<ethers.JsonRpcSigner | undefined>(undefined);
  const [ethersBrowserProvider, setEthersBrowserProvider] = useState<ethers.BrowserProvider | undefined>(undefined);
  const [ethersReadonlyProvider, setEthersReadonlyProvider] = useState<ethers.AbstractProvider | undefined>(undefined);

  const chainIdRef = useRef<number | undefined>(chainId);
  const ethersSignerRef = useRef<ethers.JsonRpcSigner | undefined>(undefined);

  const sameChain = useRef((cid: number | undefined) => cid === chainIdRef.current);
  const sameSigner = useRef((s: ethers.JsonRpcSigner | undefined) => s === ethersSignerRef.current);

  useEffect(() => { chainIdRef.current = chainId; }, [chainId]);

  useEffect(() => {
    if (!provider || !chainId || !isConnected || !accounts || accounts.length === 0) {
      ethersSignerRef.current = undefined;
      setEthersSigner(undefined);
      setEthersBrowserProvider(undefined);
      setEthersReadonlyProvider(undefined);
      return;
    }

    const bp = new ethers.BrowserProvider(provider);
    let ro: ethers.AbstractProvider = bp;
    const rpcUrl: string | undefined = initialMockChains?.[chainId];
    if (rpcUrl) {
      ro = new ethers.JsonRpcProvider(rpcUrl);
    }

    const s = new ethers.JsonRpcSigner(bp, accounts[0]);
    ethersSignerRef.current = s;
    setEthersSigner(s);
    setEthersBrowserProvider(bp);
    setEthersReadonlyProvider(ro);
  }, [provider, chainId, isConnected, accounts, initialMockChains]);

  return {
    sameChain,
    sameSigner,
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersBrowserProvider,
    ethersReadonlyProvider,
    ethersSigner,
    error,
    initialMockChains,
  };
}

const Ctx = createContext<UseMetaMaskEthersSignerState | undefined>(undefined);

export function MetaMaskEthersSignerProvider({ children, initialMockChains }: { children: ReactNode; initialMockChains: Readonly<Record<number, string>>; }) {
  const props = useMetaMaskEthersSignerInternal({ initialMockChains });
  return <Ctx.Provider value={props}>{children}</Ctx.Provider>;
}

export function useMetaMaskEthersSigner() {
  const context = useContext(Ctx);
  if (!context) throw new Error("useMetaMaskEthersSigner must be used within a MetaMaskEthersSignerProvider");
  return context;
}



