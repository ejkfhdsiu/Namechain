"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";

export function Navbar() {
  const pathname = usePathname();
  const { accounts, chainId, isConnected, connect } = useMetaMaskEthersSigner();
  const address = accounts && accounts.length > 0 ? accounts[0] : undefined;

  const isActive = (path: string) => pathname === path;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-xl bg-black/30 border-b border-white/10">
      <div className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center text-2xl transform group-hover:scale-110 transition-transform duration-300">
              ⛓️
            </div>
            <span className="text-2xl font-black bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
              NameChain
            </span>
          </Link>

          {/* Nav Links */}
          <div className="hidden md:flex items-center gap-2">
            <Link 
              href="/" 
              className={`px-5 py-2 rounded-lg font-medium transition-all duration-300 ${
                isActive('/') 
                  ? 'bg-cyan-500/20 text-cyan-400 shadow-[0_0_20px_rgba(0,217,255,0.3)]' 
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              首页
            </Link>
            <Link 
              href="/market" 
              className={`px-5 py-2 rounded-lg font-medium transition-all duration-300 ${
                isActive('/market') 
                  ? 'bg-purple-500/20 text-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.3)]' 
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              市场
            </Link>
            <Link 
              href="/my-names" 
              className={`px-5 py-2 rounded-lg font-medium transition-all duration-300 ${
                isActive('/my-names') 
                  ? 'bg-pink-500/20 text-pink-400 shadow-[0_0_20px_rgba(236,72,153,0.3)]' 
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              我的域名
            </Link>
          </div>

          {/* Wallet Info */}
          <div className="flex items-center gap-3">
            {chainId && (
              <div className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500/10 to-purple-500/10 border border-cyan-500/30">
                <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></div>
                <span className="text-sm font-semibold text-cyan-400">
                  {chainId === 31337 ? 'Localhost' : chainId === 11155111 ? 'Sepolia' : `Chain ${chainId}`}
                </span>
              </div>
            )}

            {isConnected && address ? (
              <div className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500/20 to-pink-500/20 border border-purple-400/40 font-mono text-sm font-semibold text-purple-300">
                {address.slice(0, 6)}...{address.slice(-4)}
              </div>
            ) : (
              <button 
                onClick={connect}
                className="px-6 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-semibold transition-all duration-300 transform hover:scale-105 hover:shadow-[0_0_30px_rgba(0,217,255,0.5)]"
              >
                连接钱包
              </button>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}




