/* eslint-disable @next/next/no-page-custom-font */
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import "./globals.css";
import { ThemeProvider } from "./components/ThemeProvider";
import { LocaleProvider } from "./components/LocaleProvider";
import { getDashboardLocale } from "@/lib/i18n/server";
import { getDir } from "@/lib/i18n/types";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
  ],
};

export const metadata: Metadata = {
  title: "StonePlant OS — End-to-End 5-Station Stone Factory OS",
  description: "StonePlant OS End-to-End Stone Factory Costing, PLC MES & Production ERP",
  applicationName: "StonePlant OS",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "WireCut OS",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  formatDetection: {
    telephone: false,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialLocale = await getDashboardLocale();
  const dir = getDir(initialLocale);
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang={initialLocale}
      dir={dir}
      className="dark h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <link
          rel="preload"
          href="/fonts/material-symbols-outlined.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preconnect"
          href="https://fonts.googleapis.com"
        />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-on-surface antialiased">
        <Script
          id="theme-init"
          src="/theme-init.js"
          strategy="beforeInteractive"
          nonce={nonce}
        />
        <Script
          id="ms-clarity"
          strategy="afterInteractive"
          nonce={nonce}
        >
          {`(function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "zw8dnktufk");`}
        </Script>
        <LocaleProvider initialLocale={initialLocale}>
          <ThemeProvider>{children}</ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
