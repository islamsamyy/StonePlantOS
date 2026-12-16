import type { NextConfig } from "next";

const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/fonts/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/operations", destination: "/dashboard/operations", permanent: false },
      { source: "/operations/:id", destination: "/dashboard/operations/:id", permanent: false },
      { source: "/wires", destination: "/dashboard/wires", permanent: false },
      { source: "/stones", destination: "/dashboard/stones", permanent: false },
      { source: "/upload", destination: "/dashboard/upload", permanent: false },
      { source: "/data-quality", destination: "/dashboard/data-quality", permanent: false },
      { source: "/imports", destination: "/dashboard/import-history", permanent: false },
      { source: "/import-history", destination: "/dashboard/import-history", permanent: false },
      { source: "/live", destination: "/dashboard/live-jobs", permanent: false },
      { source: "/live-jobs", destination: "/dashboard/live-jobs", permanent: false },
      { source: "/operators", destination: "/dashboard/operators", permanent: false },
      { source: "/machine-health", destination: "/dashboard/machine-health", permanent: false },
      { source: "/energy", destination: "/dashboard/energy", permanent: false },
      { source: "/downtime", destination: "/dashboard/downtime", permanent: false },
      { source: "/inventory", destination: "/dashboard/inventory", permanent: false },
      { source: "/maintenance", destination: "/dashboard/maintenance", permanent: false },
      { source: "/costing", destination: "/dashboard/costing", permanent: false },
      { source: "/orders", destination: "/dashboard/orders", permanent: false },
      { source: "/users", destination: "/dashboard/users", permanent: false },
      { source: "/settings", destination: "/dashboard/settings", permanent: false },
    ];
  },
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
