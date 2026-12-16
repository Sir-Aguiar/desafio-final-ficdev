import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/redefinir-senha",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      { prefix: "node", url: process.env.NODE_API_URL },
      { prefix: "python", url: process.env.PYTHON_API_URL },
    ].flatMap(({ prefix, url }) =>
      url
        ? [{ source: `/api/${prefix}/:path*`, destination: `${url}/:path*` }]
        : [],
    );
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
