import type { Metadata } from "next";
import { Providers } from "./providers";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "NameChain - 链上域名收藏展示平台",
  description: "基于 FHEVM 的去中心化域名 NFT 平台",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <Providers>
          <div className="relative min-h-screen">
            <Navbar />
            <main className="relative z-10 pt-20">
              {children}
            </main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
