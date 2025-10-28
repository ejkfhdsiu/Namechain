"use client";

import { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useFhevm } from "@/fhevm/useFhevm";
import { NameChainRegistryABI } from "@/abi/NameChainRegistryABI";
import { NameChainRegistryAddresses } from "@/abi/NameChainRegistryAddresses";

export default function MarketPage() {
  const { provider, chainId, ethersSigner, ethersReadonlyProvider, initialMockChains, accounts } = useMetaMaskEthersSigner();
  useFhevm({ provider, chainId, initialMockChains });
  
  const [query, setQuery] = useState("");
  const [info, setInfo] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const [listings, setListings] = useState<{
    name: string;
    suffix: string;
    price: string; // ETH string
  }[]>([]);
  const [loadingListings, setLoadingListings] = useState(false);

  const addr = useMemo(() => (chainId ? (NameChainRegistryAddresses as any)[String(chainId)]?.address : undefined), [chainId]);
  const myAddr = accounts && accounts.length > 0 ? accounts[0] : undefined;

  // ---------------------------------------------------------
  // On-chain listings (events → latest listed set)
  // ---------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!addr || !ethersReadonlyProvider) {
        setListings([]);
        return;
      }
      setLoadingListings(true);
      try {
        const c = new ethers.Contract(addr, NameChainRegistryABI.abi, ethersReadonlyProvider);
        const latest = await ethersReadonlyProvider.getBlockNumber();

        // Load events
        const [regs, lists, unlists] = (await Promise.all([
          c.queryFilter(c.filters.NameRegistered(), 0n, latest),
          c.queryFilter(c.filters.NameListed(), 0n, latest),
          c.queryFilter(c.filters.NameUnlisted(), 0n, latest),
        ])) as any[];

        // Map nameHash -> { name, suffixId }
        const nameByHash = new Map<string, { name: string; suffixId: number }>();
        for (const ev of regs as any[]) {
          const args = (ev as any).args || [];
          const nh = args[0] as string; // nameHash
          const name = args[1] as string; // name
          const suffixId = Number(args[2]); // uint16
          if (!nameByHash.has(nh)) nameByHash.set(nh, { name, suffixId });
        }

        // Merge lists/unlists into a time-ordered stream
        type E = { hash: string; listed: boolean; price?: bigint; bn: bigint; li: number };
        const stream: E[] = [];
        for (const ev of lists as any[]) {
          stream.push({
            hash: ((ev as any).args || [])[0] as string,
            listed: true,
            price: ((ev as any).args || [])[1] as bigint,
            bn: BigInt(ev.blockNumber ?? 0),
            li: ev.logIndex ?? 0,
          });
        }
        for (const ev of unlists as any[]) {
          stream.push({
            hash: ((ev as any).args || [])[0] as string,
            listed: false,
            bn: BigInt(ev.blockNumber ?? 0),
            li: ev.logIndex ?? 0,
          });
        }
        stream.sort((a, b) => (a.bn === b.bn ? a.li - b.li : a.bn < b.bn ? -1 : 1));

        // Compute latest listed status + price
        const state = new Map<string, { listed: boolean; price?: bigint }>();
        for (const e of stream) {
          const prev = state.get(e.hash) || { listed: false as boolean, price: undefined as bigint | undefined };
          state.set(e.hash, { listed: e.listed, price: e.listed && e.price !== undefined ? e.price : prev.price });
        }

        // Build listing cards
        const suffixCache = new Map<number, string>();
        const getSuffix = async (id: number) => {
          if (suffixCache.has(id)) return suffixCache.get(id)!;
          const s: string = await c.suffixes(id);
          suffixCache.set(id, s);
          return s;
        };

        const out: { name: string; suffix: string; price: string }[] = [];
        for (const [hash, s] of state.entries()) {
          if (!s.listed) continue;
          const meta = nameByHash.get(hash);
          if (!meta) continue; // could be registered before from range not fetched
          const suffix = await getSuffix(meta.suffixId);
          const priceEth = ethers.formatEther(s.price ?? 0n);
          out.push({ name: meta.name, suffix, price: priceEth });
        }

        if (!cancelled) setListings(out);
      } catch {
        if (!cancelled) setListings([]);
      } finally {
        if (!cancelled) setLoadingListings(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [addr, ethersReadonlyProvider]);

  // ---------------------------------------------------------
  // Search
  // ---------------------------------------------------------
  async function search() {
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
      setInfo({
        name: query.trim(),
        owner: res[0] as string,
        regTime: Number(res[2]),
        expTime: Number(res[3]),
        listed: res[4] as boolean,
        price: ethers.formatEther(res[5] as bigint),
      });
    } catch (e: any) {
      setMsg(e.message || "查询失败");
    } finally {
      setLoading(false);
    }
  }

  async function buy() {
    if (!info || !addr || !ethersSigner) return;

    setLoading(true);
    setMsg("正在购买...");

    try {
      const c = new ethers.Contract(addr, NameChainRegistryABI.abi, ethersSigner);
      const parts = info.name.split(".");
      const tx = await c.buyName(parts[0], `.${parts[1]}`, { value: ethers.parseEther(info.price) });
      setMsg(`交易 ${tx.hash.slice(0, 10)}...`);
      await tx.wait();
      setMsg("✅ 购买成功!");
      await search();
    } catch (e: any) {
      setMsg(`❌ ${e.reason || e.message || "购买失败"}`);
    } finally {
      setLoading(false);
    }
  }

  const isOwner = info && myAddr && (info.owner as string)?.toLowerCase() === myAddr.toLowerCase();

  return (
    <div className="min-h-screen py-16 px-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-12">
          <h1 className="text-6xl md:text-7xl font-black mb-4 bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
            域名市场
          </h1>
          <p className="text-xl text-gray-400">搜索并购买在售的域名 NFT</p>
        </div>

        {/* Search */}
        <div className="mb-10 backdrop-blur-xl bg-black/30 rounded-2xl border border-cyan-500/20 p-6 shadow-[0_0_30px_rgba(0,217,255,0.1)]">
          <div className="flex gap-4">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              placeholder="搜索域名（如 sun.chain）"
              className="flex-1 px-6 py-4 rounded-xl bg-black/50 border-2 border-cyan-500/30 text-white placeholder-gray-500 focus:border-cyan-400 focus:shadow-[0_0_20px_rgba(0,217,255,0.3)] outline-none transition-all text-lg"
              disabled={loading}
            />
            <button
              onClick={search}
              disabled={loading}
              className="px-10 py-4 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-bold text-lg transition-all duration-300 transform hover:scale-105 hover:shadow-[0_0_30px_rgba(0,217,255,0.5)] disabled:opacity-50 disabled:transform-none"
            >
              {loading ? "🔍 搜索中..." : "🔍 搜索"}
            </button>
          </div>
          {msg && (
            <div className="mt-4 p-4 rounded-xl bg-purple-500/10 border border-purple-400/30 text-purple-300 text-center">
              {msg}
            </div>
          )}
        </div>

        {/* Real Listings */}
        <div className="glass-card p-8 mb-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-3xl font-bold gradient-text">🛒 在售列表（链上）</h2>
            <span className="text-sm text-gray-400">{loadingListings ? "加载中..." : `共 ${listings.length} 条`}</span>
          </div>
          {listings.length === 0 && !loadingListings ? (
            <p className="text-gray-500">暂无在售数据。你可以在“我的域名馆”上架后，再来这里查看。</p>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {listings.map((it) => (
                <div key={`${it.name}${it.suffix}`} className="domain-card">
                  <div className="flex items-start justify-between mb-4">
                    <p className="font-mono text-2xl font-bold text-cyan-400">{`${it.name}${it.suffix}`}</p>
                    <span className="status-badge status-listed">在售</span>
                  </div>
                  <p className="text-3xl font-black gradient-text mb-2">{it.price} ETH</p>
                  <p className="text-gray-500 text-sm">在顶部输入完整域名可查看详情与购买</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Result (Search) */}
        {info && (
          <div className="backdrop-blur-xl bg-gradient-to-br from-cyan-500/10 to-purple-500/10 rounded-3xl border-2 border-cyan-500/30 p-10 shadow-[0_0_50px_rgba(0,217,255,0.2)] mb-10">
            <div className="flex items-start justify-between mb-8">
              <div>
                <h2 className="text-5xl md:text-6xl font-black mb-3 bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
                  {info.name}
                </h2>
                <p className="text-gray-500 font-mono text-sm">Owner: {(info.owner as string)?.slice(0, 6)}...{(info.owner as string)?.slice(-4)}</p>
              </div>
              {info.listed ? (
                <span className="status-badge status-listed text-base">🔥 在售中</span>
              ) : (
                <span className="status-badge status-owned text-base">✓ 已拥有</span>
              )}
            </div>

            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div className="p-5 rounded-xl bg-white/5">
                <p className="text-gray-500 text-sm mb-2">价格</p>
                <p className="text-4xl font-black gradient-text">{info.price} ETH</p>
              </div>
            </div>

            {info.listed && info.price !== "0.0" && (
              <button onClick={buy} disabled={loading || isOwner} className="neon-btn w-full text-lg">
                {isOwner ? "你是拥有者，不能购买" : loading ? "购买中..." : `💰 立即购买 (${info.price} ETH)`}
              </button>
            )}
          </div>
        )}

        {/* Demo Listings (fallback) */}
        <div className="glass-card p-10">
          <h2 className="text-3xl font-bold mb-6 gradient-text">🔥 热门在售</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { name: 'crypto.chain', price: '0.5' },
              { name: 'nft.meta', price: '0.3' },
              { name: 'defi.dao', price: '0.8' },
            ].map((item) => (
              <div key={item.name} className="domain-card">
                <div className="flex items-start justify-between mb-4">
                  <p className="font-mono text-2xl font-bold text-cyan-400">{item.name}</p>
                  <span className="status-badge status-listed">在售</span>
                </div>
                <p className="text-3xl font-black gradient-text mb-2">{item.price} ETH</p>
                <p className="text-gray-500 text-sm">搜索查看详情</p>
              </div>
            ))}
          </div>
          <p className="text-center text-gray-600 text-sm mt-8">💡 实际列表建议通过事件索引或服务端索引获取</p>
        </div>
      </div>
    </div>
  );
}
