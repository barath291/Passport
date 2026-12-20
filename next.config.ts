import type { NextConfig } from "next";
const api = process.env.API_BASE_URL?.replace(/\/$/, "");
const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_MOCK_API: api ? "false" : "true" },
  async rewrites() {
    return api
      ? [{ source: "/api/:path*", destination: api + "/api/:path*" }]
      : [];
  },
  async headers() {
    const dev = process.env.NODE_ENV === "development";
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob:${dev ? " ws: wss:" : ""}; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'`,
          },
        ],
      },
    ];
  },
};
export default config;
