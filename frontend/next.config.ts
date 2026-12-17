import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O Streamlit exige /chat/ com barra final; sem isto o Next a tira e os dois redirecionam um ao outro.
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      {
        source: "/redefinir-senha",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      // A página só embute o chat do próprio host; ninguém mais embute o chat.
      {
        source: "/atendimento/conversa",
        headers: [{ key: "Content-Security-Policy", value: "frame-src 'self'" }],
      },
    ];
  },
  async rewrites() {
    const api = [
      { prefix: "node", url: process.env.NODE_API_URL },
      { prefix: "python", url: process.env.PYTHON_API_URL },
    ].flatMap(({ prefix, url }) =>
      url
        ? [{ source: `/api/${prefix}/:path*`, destination: `${url}/:path*` }]
        : [],
    );
    // Chat web (Streamlit) no mesmo host, inclusive o websocket em /chat/_stcore/stream.
    const chat = process.env.CHAT_API_URL;
    return [
      ...api,
      ...(chat
        ? [
            { source: "/chat", destination: `${chat}/chat` },
            { source: "/chat/", destination: `${chat}/chat/` },
            { source: "/chat/:path+", destination: `${chat}/chat/:path+` },
          ]
        : []),
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
