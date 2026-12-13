// next.config.ts
import type { NextConfig } from "next";
import { resolverUrlApi } from "./lib/config";
import { montarCabecalhosDeSeguranca } from "./lib/securityHeaders";

const producao = process.env.NODE_ENV === "production";

/*
 * Resolver aqui também é a trava de configuração: build de produção sem
 * NEXT_PUBLIC_API_URL falha nomeando a variável, em vez de publicar um
 * bundle que chama localhost no navegador do visitante. O CI injeta uma
 * URL dummy no build, então ele não é afetado; em dev, o padrão local vale.
 */
const apiUrl = resolverUrlApi(process.env.NEXT_PUBLIC_API_URL, process.env.NODE_ENV);

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    // next/image recusa host remoto não declarado. As artes vêm por URL
    // assinada do R2, e avatares de seed vêm do Unsplash — sem isso a lista
    // de feedbacks quebra com "Invalid src prop".
    remotePatterns: [
      { protocol: "https", hostname: "**.r2.cloudflarestorage.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  async rewrites() {
    return [
      { source: "/shared/:token", destination: "/l/:token" },
    ];
  },
  async headers() {
    // CSP e companhia em lib/securityHeaders.ts, com o inventário do que
    // o app carrega (analytics, Turnstile, mídia assinada, API).
    return [
      {
        source: "/:path*",
        headers: montarCabecalhosDeSeguranca({ apiUrl, producao }),
      },
    ];
  },
  // Se TypeScript estiver travando o build, descomente:
  // typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
