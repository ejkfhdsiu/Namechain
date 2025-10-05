"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createFhevmInstance } from "./internal/fhevm";
import type { Eip1193Provider } from "ethers";

export type FhevmGoState = "idle" | "loading" | "ready" | "error";

export function useFhevm(parameters: {
  provider: string | Eip1193Provider | undefined;
  chainId: number | undefined;
  enabled?: boolean;
  initialMockChains?: Readonly<Record<number, string>>;
}) {
  const { provider, chainId, initialMockChains, enabled = true } = parameters;
  const [instance, setInstance] = useState<any | undefined>(undefined);
  const [status, setStatus] = useState<FhevmGoState>("idle");
  const [error, setError] = useState<Error | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setInstance(undefined);
    setError(undefined);
    setStatus("idle");
    if (provider !== undefined) {
      setStatus("loading");
      const ac = new AbortController();
      abortRef.current = ac;
      createFhevmInstance({ provider, mockChains: initialMockChains as Record<number, string> })
        .then((i) => {
          if (ac.signal.aborted) return;
          setInstance(i);
          setStatus("ready");
        })
        .catch((e) => {
          if (ac.signal.aborted) return;
          setInstance(undefined);
          setError(e);
          setStatus("error");
        });
    }
  }, [provider, initialMockChains]);

  useEffect(() => { if (enabled) refresh(); }, [enabled, refresh, chainId]);

  return { instance, refresh, error, status };
}

