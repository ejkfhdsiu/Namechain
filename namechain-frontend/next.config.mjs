/** @type {import('next').NextConfig} */
const isCI = process.env.GITHUB_ACTIONS === 'true';
const repoName = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || '';

const nextConfig = {
  reactStrictMode: true,
  experimental: {
    esmExternals: true,
  },
  // Static export for GitHub Pages
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // Use basePath/assetPrefix only on CI (GitHub Pages)
  basePath: isCI && repoName ? `/${repoName}` : '',
  assetPrefix: isCI && repoName ? `/${repoName}/` : '',
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          // Allow using <script> from our CDN under COEP
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
