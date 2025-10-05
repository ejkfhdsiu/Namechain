"use client";

import { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useFhevm } from "@/fhevm/useFhevm";
import { NameChainRegistryABI } from "@/abi/NameChainRegistryABI";
import { NameChainRegistryAddresses } from "@/abi/NameChainRegistryAddresses";

export default function MyNamesPage() {
  const { provider, chainId, accounts, ethersSigner, ethersReadonlyProvider, initialMockChains } = useMetaMaskEthersSigner();
  const { instance } = useFhevm({ provider, chainId, initialMockChains });
  
  const [query, setQuery] = useState("");
  const [info, setInfo] = useState<any>(null);
  const [price, setPrice] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const [owned, setOwned] = useState<Array<{
    fullName: string;
    listed: boolean;
    priceEth: string;
  }>>([]);
  const [loadingOwned, setLoadingOwned] = useState(false);

  const myAddr = accounts && accounts.length > 0 ? accounts[0] : undefined;
  const addr = chainId ? (NameChainRegistryAddresses as any)[String(chainId)]?.address : undefined;

  const contract = useMemo(() => {
    if (!addr || !ethersReadonlyProvider) return undefined as unknown as ethers.Contract | undefined;
    return new ethers.Contract(addr, NameChainRegistryABI.abi, ethersReadonlyProvider);
  }, [addr, ethersReadonlyProvider]);

  // ------------------------ Owned domains (auto) ------------------------
  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!contract || !myAddr) {
        setOwned([]);
        return;
      }
      setLoadingOwned(true);
      try {
        const latest = await ethersReadonlyProvider!.getBlockNumber();
        // Get initial registrations to know token ids + names
        const regs = await contract.queryFilter(contract.filters.NameRegistered(), 0n, latest);
        const metas: Array<{ hash: string; fullName: string }> = regs.map((ev: any) => ({
          hash: ev.args[0] as string,
          fullName: ev.args[1] as string,
        }));

        // For each token, check real-time owner
        const results = await Promise.all(
          metas.map(async (m) => {
            const tokenId = BigInt(m.hash);
            try {
              const owner: string = await contract.ownerOf(tokenId);
              if (owner.toLowerCase() !== myAddr!.toLowerCase()) return null;
              const ni = await contract.getNameInfo(m.fullName.split(".")[0], `.${m.fullName.split(".")[1]}`);
              return {
                fullName: m.fullName,
                listed: ni[4] as boolean,
                priceEth: ethers.formatEther(ni[5] as bigint),
              };
            } catch {
              return null;
            }
          })
        );
        const filtered = results.filter(Boolean) as Array<{ fullName: string; listed: boolean; priceEth: string }>;
        if (!cancelled) setOwned(filtered);
      } finally {
        if (!cancelled) setLoadingOwned(false);
      }
    }
    run();
    return () => { cancelled = true; };
  }, [contract, myAddr, ethersReadonlyProvider]);

  // ------------------------ Query single ------------------------
  async function searchMine() {
    if (!addr || !ethersReadonlyProvider || !query.trim()) return;

    setLoading(true);
    setMsg("");
    setInfo(null);

    try {
      const c = new ethers.Contract(addr, NameChainRegistryABI.abi, ethersReadonlyProvider);
      const parts = query.trim().split(".");
      if (parts.length !== 2) {
        setMsg("格式: 域名.后缀（如 sun.chain）");
        return;
      }
      const res = await c.getNameInfo(parts[0], `.${parts[1]}`);
      if (res[0].toLowerCase() !== myAddr?.toLowerCase()) {
        setMsg("你不是该域名的拥有者");
        return;
      }

      setInfo({
        name: query.trim(),
        owner: res[0],
        regTime: Number(res[2]),
        expTime: Number(res[3]),
        listed: res[4],
        price: ethers.formatEther(res[5]),
      });
    } catch (e: any) {
      const m: string = e?.reason || e?.message || "查询失败";
      if (m.includes("sfx!allowed")) {
        setMsg("该后缀未启用，请使用 .chain / .meta / .dao");
      } else {
        setMsg(m);
      }
    } finally {
      setLoading(false);
    }
  }

  // ------------------------ List / Cancel ------------------------
  async function list() {
    if (!info || !addr || !ethersSigner || !instance || !price) return;

    setLoading(true);
    setMsg("正在上架...");

    try {
      const c = new ethers.Contract(addr, NameChainRegistryABI.abi, ethersSigner);
      const parts = info.name.split(".");
      const wei = ethers.parseEther(price); // on-chain明文价格

      // FHE演示加密：使用“毫以太”为单位，存入 euint32
      const priceMilliEth = Math.max(0, Math.round(parseFloat(price) * 1000));
      const input = instance.createEncryptedInput(addr as `0x${string}`, ethersSigner.address as `0x${string}`);
      input.add32(priceMilliEth);
      const { handles, inputProof } = await input.encrypt();

      const tx = await c.listName(parts[0], `.${parts[1]}`, wei, handles[0], inputProof);
      setMsg(`交易 ${tx.hash.slice(0, 10)}...`);
      await tx.wait();
      setMsg("✅ 上架成功!");
      await searchMine();
    } catch (e: any) {
      setMsg(`❌ ${e.reason || e.message || "上架失败"}`);
    } finally {
      setLoading(false);
    }
  }

  async function cancel() {
    if (!info || !addr || !ethersSigner) return;

    setLoading(true);
    setMsg("正在取消...");

    try {
      const c = new ethers.Contract(addr, NameChainRegistryABI.abi, ethersSigner);
      const parts = info.name.split(".");
      const tx = await c.cancelListing(parts[0], `.${parts[1]}`);
      setMsg(`交易 ${tx.hash.slice(0, 10)}...`);
      await tx.wait();
      setMsg("✅ 已取消上架!");
      await searchMine();
    } catch (e: any) {
      setMsg(`❌ ${e.reason || e.message || "取消失败"}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen py-16 px-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-12">
          <h1 className="text-6xl md:text-7xl font-black mb-4 bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
            我的域名馆
          </h1>
          <p className="text-xl text-gray-400 mb-4">管理你的域名 NFT 收藏</p>
          {myAddr && (
            <div className="inline-flex items-center gap-3 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500/20 to-pink-500/20 border border-purple-400/40">
              <div className="w-3 h-3 rounded-full bg-purple-400 animate-pulse"></div>
              <span className="font-mono font-semibold text-purple-300">{myAddr}</span>
            </div>
          )}
        </div>

        {/* Owned list */}
        <div className="backdrop-blur-xl bg-black/30 rounded-3xl border border-white/10 p-10 shadow-2xl mb-10">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-3xl">💎</span>
            <h2 className="text-2xl font-bold text-white">我拥有的域名（链上）</h2>
            <span className="text-sm text-gray-500">{loadingOwned ? "加载中..." : `共 ${owned.length} 个`}</span>
          </div>
          {owned.length === 0 && !loadingOwned ? (
            <p className="text-gray-500">你还没有域名。先去“市场”购买或在此页搜索你的域名并上架。</p>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {owned.map((d) => (
                <div key={d.fullName} className="p-6 rounded-2xl bg-gradient-to-br from-purple-500/10 to-purple-500/5 border border-purple-500/20 hover:border-purple-400/50 hover:shadow-[0_0_30px_rgba(168,85,247,0.2)] transition-all duration-300">
                  <p className="text-2xl font-bold mb-3 text-purple-400 font-mono">{d.fullName}</p>
                  <div className="flex items-center justify-between">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold border ${d.listed ? "bg-cyan-500/20 border-cyan-400 text-cyan-300" : "bg-purple-500/20 border-purple-400 text-purple-300"}`}>
                      {d.listed ? "在售" : "已拥有"}
                    </span>
                    <span className="text-gray-400 text-sm">{d.priceEth} ETH</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Query */}
        <div className="backdrop-blur-xl bg-black/30 rounded-2xl border border-purple-500/20 p-6 shadow-[0_0_30px_rgba(168,85,247,0.1)] mb-10">
          <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-white">
            <span>🔍</span>
            查询我的域名
          </h2>
          <div className="flex gap-4">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && searchMine()}
              placeholder="输入域名（如 sun.chain）"
              className="flex-1 px-6 py-4 rounded-xl bg-black/50 border-2 border-purple-500/30 text-white placeholder-gray-500 focus:border-purple-400 focus:shadow-[0_0_20px_rgba(168,85,247,0.3)] outline-none transition-all text-lg"
              disabled={loading}
            />
            <button
              onClick={searchMine}
              disabled={loading || !myAddr}
              className="px-10 py-4 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 hover:from-purple-400 hover:to-pink-500 text-white font-bold text-lg transition-all duration-300 transform hover:scale-105 hover:shadow-[0_0_30px_rgba(168,85,247,0.5)] disabled:opacity-50 disabled:transform-none"
            >
              {loading ? "查询中..." : "查询"}
            </button>
          </div>
          {msg && (
            <div className="mt-4 p-4 rounded-xl bg-purple-500/10 border border-purple-400/30 text-purple-300 text-center">
              {msg}
            </div>
          )}
        </div>

        {/* Domain Info */}
        {info && (
          <div className="backdrop-blur-xl bg-gradient-to-br from-purple-500/10 to-pink-500/10 rounded-3xl border-2 border-purple-500/30 p-10 shadow-[0_0_50px_rgba(168,85,247,0.2)]">
            <div className="flex items-start justify-between mb-8">
              <div>
                <h2 className="text-5xl md:text-6xl font-black mb-3 bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                  {info.name}
                </h2>
                <p className="text-gray-400 font-mono text-sm">✓ 你是拥有者</p>
              </div>
              {info.listed ? (
                <span className="px-4 py-2 rounded-full bg-cyan-500/20 border-2 border-cyan-400 text-cyan-400 text-sm font-bold shadow-[0_0_20px_rgba(0,217,255,0.3)]">
                  🔥 已上架
                </span>
              ) : (
                <span className="px-4 py-2 rounded-full bg-purple-500/20 border-2 border-purple-400 text-purple-400 text-sm font-bold">
                  💎 未上架
                </span>
              )}
            </div>

            <div className="grid md:grid-cols-3 gap-6 mb-8">
              <div className="p-6 rounded-xl bg-black/30 border border-white/10">
                <p className="text-gray-500 text-sm mb-2">注册时间</p>
                <p className="text-white text-lg">{new Date(info.regTime * 1000).toLocaleDateString('zh-CN')}</p>
              </div>
              <div className="p-6 rounded-xl bg-black/30 border border-white/10">
                <p className="text-gray-500 text-sm mb-2">到期时间</p>
                <p className="text-white text-lg">{new Date(info.expTime * 1000).toLocaleDateString('zh-CN')}</p>
              </div>
              <div className="p-6 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 border-2 border-purple-400/50">
                <p className="text-gray-300 text-sm mb-2">当前价格</p>
                <p className="text-3xl font-black bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                  {info.price} ETH
                </p>
              </div>
            </div>

            {!info.listed ? (
              <div>
                <h3 className="text-2xl font-bold mb-6 text-white flex items-center gap-2">
                  <span>📦</span>
                  上架出售
                </h3>
                <div className="flex gap-4">
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="设置价格（ETH）"
                    className="flex-1 px-6 py-4 rounded-xl bg-black/50 border-2 border-purple-500/30 text-white placeholder-gray-500 focus:border-purple-400 focus:shadow-[0_0_20px_rgba(168,85,247,0.3)] outline-none transition-all text-lg"
                    disabled={loading}
                  />
                  <button
                    onClick={list}
                    disabled={loading || !instance}
                    className="px-10 py-4 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 hover:from-purple-400 hover:to-pink-500 text-white font-bold text-lg transition-all duration-300 transform hover:scale-105 hover:shadow-[0_0_30px_rgba(168,85,247,0.5)] disabled:opacity-50 disabled:transform-none"
                  >
                    {loading ? "上架中..." : "🚀 上架"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={cancel}
                disabled={loading}
                className="w-full py-5 rounded-xl bg-gradient-to-r from-red-500 to-pink-600 hover:from-red-400 hover:to-pink-500 text-white font-bold text-lg transition-all duration-300 transform hover:scale-[1.02] hover:shadow-[0_0_30px_rgba(239,68,68,0.5)] disabled:opacity-50"
              >
                {loading ? "取消中..." : "❌ 取消上架"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
