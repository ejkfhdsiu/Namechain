"use client";

import { useState } from "react";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useFhevm } from "@/fhevm/useFhevm";
import { ethers } from "ethers";
import { NameChainRegistryABI } from "@/abi/NameChainRegistryABI";
import { NameChainRegistryAddresses } from "@/abi/NameChainRegistryAddresses";

export default function HomePage() {
  const { provider, chainId, ethersSigner, initialMockChains, isConnected } = useMetaMaskEthersSigner();
  const { instance: fhevmInstance, status } = useFhevm({ provider, chainId, initialMockChains });
  
  const [name, setName] = useState("");
  const [suffix, setSuffix] = useState(".chain");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const addr = chainId ? (NameChainRegistryAddresses as any)[String(chainId)]?.address : undefined;

  async function register() {
    if (!addr || !ethersSigner || !name.trim()) {
      setMsg("请连接钱包并输入域名");
      return;
    }

    setLoading(true);
    setMsg("正在注册域名...");

    try {
      const c = new ethers.Contract(addr, NameChainRegistryABI.abi, ethersSigner);
      const fee = await c.registrationFee();
      const tx = await c.registerName(name.trim(), suffix, { value: fee });
      setMsg(`交易已提交 ${tx.hash.slice(0, 10)}...`);
      await tx.wait();
      setMsg(`✅ 注册成功！${name.trim()}${suffix}`);
      setName("");
    } catch (e: any) {
      setMsg(`❌ ${e.reason || e.message || "注册失败"}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen relative">
      {/* Hero */}
      <section className="relative pt-32 pb-20 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <h1 className="text-7xl md:text-9xl font-black mb-8 leading-tight">
            <span className="inline-block bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-transparent animate-pulse">
              链上域名
            </span>
            <br />
            <span className="text-white">收藏展示平台</span>
          </h1>
          
          <div className="mb-10 flex items-center justify-center gap-3">
            <span className={
              `inline-flex items-center px-4 py-2 rounded-xl border text-sm font-semibold ` +
              (status === "ready"
                ? "border-cyan-400 text-cyan-300 bg-cyan-500/10"
                : status === "loading"
                ? "border-yellow-400 text-yellow-300 bg-yellow-500/10"
                : status === "error"
                ? "border-red-400 text-red-300 bg-red-500/10"
                : "border-gray-600 text-gray-400 bg-white/5")
            }>
              <span className={`w-2 h-2 rounded-full mr-2 ` + (status === "ready" ? "bg-cyan-400" : status === "loading" ? "bg-yellow-400 animate-pulse" : status === "error" ? "bg-red-400" : "bg-gray-500")}></span>
              {status === "ready" && "FHEVM 已就绪"}
              {status === "loading" && "FHEVM 初始化中..."}
              {status === "error" && "FHEVM 初始化失败"}
              {status === "idle" && "FHEVM 未启动"}
            </span>
          </div>

          <p className="text-xl md:text-2xl text-gray-400 mb-16 max-w-3xl mx-auto leading-relaxed">
            基于 <span className="text-cyan-400 font-bold">FHEVM</span> 全同态加密技术
            <br />
            注册、收藏、展示和转让个性化域名 NFT
          </p>

          {/* Register Box */}
          <div className="max-w-3xl mx-auto backdrop-blur-2xl bg-gradient-to-br from-cyan-500/10 via-purple-500/10 to-pink-500/10 rounded-3xl border-2 border-cyan-500/30 p-8 md:p-12 shadow-[0_0_50px_rgba(0,217,255,0.2)]">
            <h2 className="text-3xl font-bold mb-8 bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
              🪪 注册域名
            </h2>

            <div className="flex flex-col md:flex-row gap-4 mb-6">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="输入你的域名"
                className="flex-1 px-6 py-4 rounded-xl bg-black/50 border-2 border-cyan-500/30 text-white placeholder-gray-500 focus:border-cyan-400 focus:shadow-[0_0_20px_rgba(0,217,255,0.3)] outline-none transition-all duration-300 text-lg"
                disabled={loading}
              />
              <select
                value={suffix}
                onChange={(e) => setSuffix(e.target.value)}
                className="px-6 py-4 rounded-xl bg-black/50 border-2 border-purple-500/30 text-white focus:border-purple-400 focus:shadow-[0_0_20px_rgba(168,85,247,0.3)] outline-none transition-all duration-300 text-lg md:w-48 appearance-none cursor-pointer"
                disabled={loading}
                style={{
                  backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%2300d9ff' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M6 8l4 4 4-4'/%3E%3C/svg%3E\")",
                  backgroundPosition: "right 0.75rem center",
                  backgroundRepeat: "no-repeat",
                  backgroundSize: "1.5em 1.5em",
                }}
              >
                <option value=".chain">.chain</option>
                <option value=".meta">.meta</option>
                <option value=".dao">.dao</option>
              </select>
            </div>

            {name.trim() && (
              <div className="mb-6 p-6 rounded-2xl bg-gradient-to-r from-cyan-500/20 to-purple-500/20 border-2 border-cyan-400/50 shadow-[0_0_30px_rgba(0,217,255,0.2)]">
                <p className="text-center">
                  <span className="text-gray-400 text-lg">预览：</span>
                  <span className="ml-3 text-4xl font-black bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
                    {name.trim()}{suffix}
                  </span>
                </p>
              </div>
            )}

            <button
              onClick={register}
              disabled={!isConnected || loading || !name.trim()}
              className="w-full py-5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-bold text-lg transition-all duration-300 transform hover:scale-[1.02] hover:shadow-[0_0_40px_rgba(0,217,255,0.5)] disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
            >
              {loading ? "注册中..." : isConnected ? "🚀 立即注册" : "请先连接钱包"}
            </button>

            {msg && (
              <div className="mt-6 p-5 rounded-xl bg-black/50 border border-purple-400/30 text-purple-300">
                <p className="text-center font-medium">{msg}</p>
              </div>
            )}

            {addr && (
              <p className="mt-4 text-center text-gray-600 text-xs font-mono">
                合约 {addr.slice(0, 6)}...{addr.slice(-4)}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-3 gap-8">
            <div className="group p-8 rounded-2xl bg-gradient-to-br from-cyan-500/5 to-cyan-500/10 border border-cyan-500/20 hover:border-cyan-400/50 hover:shadow-[0_0_40px_rgba(0,217,255,0.2)] transition-all duration-500 transform hover:-translate-y-2">
              <div className="text-6xl mb-6 group-hover:scale-110 transition-transform duration-300">🏪</div>
              <h3 className="text-2xl font-bold mb-3 text-cyan-400">域名市场</h3>
              <p className="text-gray-400 leading-relaxed">浏览和购买链上在售的热门域名</p>
            </div>

            <div className="group p-8 rounded-2xl bg-gradient-to-br from-purple-500/5 to-purple-500/10 border border-purple-500/20 hover:border-purple-400/50 hover:shadow-[0_0_40px_rgba(168,85,247,0.2)] transition-all duration-500 transform hover:-translate-y-2">
              <div className="text-6xl mb-6 group-hover:scale-110 transition-transform duration-300">💎</div>
              <h3 className="text-2xl font-bold mb-3 text-purple-400">我的域名馆</h3>
              <p className="text-gray-400 leading-relaxed">管理和展示你的域名 NFT 收藏</p>
            </div>

            <div className="group p-8 rounded-2xl bg-gradient-to-br from-pink-500/5 to-pink-500/10 border border-pink-500/20 hover:border-pink-400/50 hover:shadow-[0_0_40px_rgba(236,72,153,0.2)] transition-all duration-500 transform hover:-translate-y-2">
              <div className="text-6xl mb-6 group-hover:scale-110 transition-transform duration-300">🔐</div>
              <h3 className="text-2xl font-bold mb-3 text-pink-400">FHEVM 加密</h3>
              <p className="text-gray-400 leading-relaxed">使用全同态加密保护交易隐私</p>
            </div>
          </div>
        </div>
      </section>

      {/* Hot Domains */}
      <section className="py-20 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="backdrop-blur-xl bg-black/30 rounded-3xl border border-white/10 p-10 shadow-2xl">
            <div className="flex items-center gap-3 mb-10">
              <span className="text-5xl">🔥</span>
              <h2 className="text-4xl font-black bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
                热门域名
              </h2>
            </div>

            <div className="grid md:grid-cols-4 gap-6">
              {['sun.chain', 'dream.meta', 'dao.dao', 'web3.chain'].map((d, i) => (
                <div 
                  key={d}
                  className="p-6 rounded-2xl bg-gradient-to-br from-white/5 to-white/0 border border-white/10 hover:border-cyan-400/50 hover:shadow-[0_0_30px_rgba(0,217,255,0.2)] transition-all duration-300 transform hover:-translate-y-1 cursor-pointer"
                  style={{ animationDelay: `${i * 100}ms` }}
                >
                  <p className="text-2xl font-bold mb-3 bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
                    {d}
                  </p>
                  <div className="inline-block px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/50 text-purple-300 text-xs font-semibold">
                    已注册
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
