"use client";

import { createContext, ReactNode, useContext, useMemo, useRef } from "react";

export type GenericStringStorage = {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  removeItem: (k: string) => Promise<void>;
};

const Ctx = createContext<{ storage: GenericStringStorage } | undefined>(undefined);

export function InMemoryStorageProvider({ children }: { children: ReactNode }) {
  const mapRef = useRef<Map<string, string>>(new Map());

  const storage: GenericStringStorage = useMemo(() => ({
    async getItem(k) { return mapRef.current.get(k) ?? null; },
    async setItem(k, v) { mapRef.current.set(k, v); },
    async removeItem(k) { mapRef.current.delete(k); },
  }), []);

  return <Ctx.Provider value={{ storage }}>{children}</Ctx.Provider>;
}

export function useInMemoryStorage() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useInMemoryStorage must be used within InMemoryStorageProvider");
  return v;
}



