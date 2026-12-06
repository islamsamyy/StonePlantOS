import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WireCut OS — Maadi Marble ERP",
    short_name: "WireCut OS",
    description:
      "Multi-Wire Saw Operations, Shift Handover Log, Downtime & Production ERP — installable shop-floor app with offline sync.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0f172a",
    theme_color: "#0f172a",
    lang: "ar",
    dir: "rtl",
    categories: ["business", "productivity", "utilities"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Operator Shift Log",
        short_name: "Shift Log",
        description: "Record shift handover and machine readings",
        url: "/dashboard/operator-log",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Groove Sheet",
        short_name: "Groove Sheet",
        description: "Log cuts on roller groove sets",
        url: "/dashboard/groove-sheet",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Downtime & Stops",
        short_name: "Downtime",
        description: "Classify machine stops and downtime causes",
        url: "/dashboard/downtime",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Operations",
        short_name: "Operations",
        description: "View cutting operations and live jobs",
        url: "/dashboard/operations",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
