import { SDK_CDN_URL } from "./constants";

export type FhevmRelayerSDKType = {
  initSDK: (options?: unknown) => Promise<boolean>;
  createInstance: (config: any) => Promise<any>;
  SepoliaConfig: any;
  __initialized__?: boolean;
};

export type FhevmWindowType = { relayerSDK: FhevmRelayerSDKType };

function objHasProperty<T extends object, K extends PropertyKey>(obj: T, propertyName: K, type: string) {
  if (!obj || typeof obj !== "object") return false;
  if (!(propertyName in obj)) return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const value: any = (obj as any)[propertyName];
  if (value === null || value === undefined) return false;
  return typeof value === type;
}

function isFhevmRelayerSDKType(o: unknown): o is FhevmRelayerSDKType {
  if (typeof o !== "object" || o === null) return false;
  return (
    objHasProperty(o as object, "initSDK", "function") &&
    objHasProperty(o as object, "createInstance", "function") &&
    objHasProperty(o as object, "SepoliaConfig", "object")
  );
}

export class RelayerSDKLoader {
  public load(): Promise<void> {
    if (typeof window === "undefined") return Promise.reject(new Error("browser only"));
    if ("relayerSDK" in window) {
      // @ts-expect-error
      if (!isFhevmRelayerSDKType(window.relayerSDK)) throw new Error("invalid relayerSDK");
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const existingScript = document.querySelector(`script[src="${SDK_CDN_URL}"]`);
      if (existingScript) {
        // @ts-expect-error
        if (!isFhevmRelayerSDKType(window.relayerSDK)) return reject(new Error("invalid relayerSDK"));
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = SDK_CDN_URL;
      script.async = true;
      // Ensure CORP so COEP=require-corp can load it
      (script as any).crossOrigin = "anonymous";
      script.onload = () => {
        // @ts-expect-error
        if (!isFhevmRelayerSDKType(window.relayerSDK)) return reject(new Error("invalid relayerSDK"));
        resolve();
      };
      script.onerror = () => reject(new Error("failed to load relayer sdk"));
      document.head.appendChild(script);
    });
  }
}

