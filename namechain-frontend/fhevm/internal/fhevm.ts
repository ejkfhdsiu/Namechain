"use client";

import { Eip1193Provider, JsonRpcProvider } from "ethers";
import { RelayerSDKLoader } from "./RelayerSDKLoader";

export type FhevmInstance = any;

async function loadRelayerSDKViaCDN() {
  try {
    const loaderMod = await import("./RelayerSDKLoader");
    const loader = new loaderMod.RelayerSDKLoader();
    await loader.load();
    // @ts-expect-error
    return (window as any).relayerSDK as any;
  } catch (e) {
    return undefined;
  }
}

async function loadRelayerSDKViaPackage() {
  try {
    const web = await import("@zama-fhe/relayer-sdk/web");
    const bundle = await import("@zama-fhe/relayer-sdk/bundle");
    return {
      initSDK: (web as any).initSDK,
      createInstance: (bundle as any).createInstance,
      SepoliaConfig: (bundle as any).SepoliaConfig || (web as any).SepoliaConfig,
      __initialized__: false,
    } as any;
  } catch (e) {
    return undefined;
  }
}

async function getChainId(providerOrUrl: Eip1193Provider | string): Promise<number> {
  if (typeof providerOrUrl === "string") {
    const provider = new JsonRpcProvider(providerOrUrl);
    return Number((await provider.getNetwork()).chainId);
  }
  const chainId = await providerOrUrl.request({ method: "eth_chainId" });
  return Number.parseInt(chainId as string, 16);
}

async function getFHEVMRelayerMetadata(rpcUrl: string) {
  const rpc = new JsonRpcProvider(rpcUrl);
  try {
    return await rpc.send("fhevm_relayer_metadata", []);
  } catch {
    return undefined;
  }
}

export async function createFhevmInstance(parameters: {
  provider: Eip1193Provider | string;
  mockChains?: Record<number, string>;
}): Promise<FhevmInstance> {
  const { provider, mockChains } = parameters;
  const chainId = await getChainId(provider);

  const rpcUrl = typeof provider === "string" ? provider : (mockChains?.[chainId]);

  if (chainId === 31337 && rpcUrl) {
    const metadata = await getFHEVMRelayerMetadata(rpcUrl);
    if (metadata) {
      const mod = await import("./mock/fhevmMock");
      return mod.fhevmMockCreateInstance({ rpcUrl, chainId, metadata });
    }
  }

  // Prefer local package (avoids COEP/CORP issues with CDN). Fallback to CDN.
  let relayerSDK: any = await loadRelayerSDKViaPackage();
  if (!relayerSDK) {
    relayerSDK = await loadRelayerSDKViaCDN();
  }
  if (!relayerSDK) {
    throw new Error("Unable to load FHEVM Relayer SDK");
  }
  if (!relayerSDK.__initialized__) {
    try { await relayerSDK.initSDK(); } catch {}
    relayerSDK.__initialized__ = true;
  }

  const config = {
    ...relayerSDK.SepoliaConfig,
    network: provider,
  };

  return relayerSDK.createInstance(config);
}

