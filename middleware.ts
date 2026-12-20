import "@/lib/supabase/ws-polyfill";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";

function buildCspHeader(nonce: string): string {
  const isDev = process.env.NODE_ENV === "development";
  const scriptSrc = isDev
    ? `'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `'self' 'nonce-${nonce}' 'strict-dynamic'`;
  return `default-src 'self'; script-src ${scriptSrc} https://www.clarity.ms https://*.clarity.ms; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://fonts.googleapis.com https://fonts.gstatic.com https://www.clarity.ms https://*.clarity.ms; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none';`;
}

export function resolveTenantFromHost(hostHeader: string | null): {
  slug: string | null;
  customDomain: string | null;
} {
  if (!hostHeader) return { slug: null, customDomain: null };
  const hostname = hostHeader.split(":")[0]?.trim().toLowerCase() ?? "";
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    /^\d+\.\d+\.\d+\.\d+$/.test(hostname)
  ) {
    return { slug: null, customDomain: null };
  }

  if (hostname.endsWith(".localhost")) {
    const sub = hostname.slice(0, -".localhost".length);
    if (!sub || sub === "www" || sub === "app") {
      return { slug: null, customDomain: null };
    }
    return { slug: sub, customDomain: null };
  }

  const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "")
    .trim()
    .toLowerCase();
  if (rootDomain) {
    if (hostname === rootDomain || hostname === `www.${rootDomain}`) {
      return { slug: null, customDomain: null };
    }
    if (hostname.endsWith(`.${rootDomain}`)) {
      const sub = hostname.slice(0, -(`.${rootDomain}`).length);
      if (!sub || sub === "www" || sub === "app") {
        return { slug: null, customDomain: null };
      }
      return { slug: sub, customDomain: null };
    }
    if (!hostname.endsWith(".vercel.app")) {
      return { slug: null, customDomain: hostname };
    }
    return { slug: null, customDomain: null };
  }

  if (hostname.endsWith(".vercel.app")) {
    return { slug: null, customDomain: null };
  }

  const parts = hostname.split(".");
  if (parts.length >= 3 && parts[0] !== "www" && parts[0] !== "app") {
    return { slug: parts[0], customDomain: null };
  }

  return { slug: null, customDomain: null };
}

export async function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const cspHeader = buildCspHeader(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const { slug, customDomain } = resolveTenantFromHost(
    request.headers.get("host")
  );
  if (slug) {
    requestHeaders.set("x-tenant-slug", slug);
  }
  if (customDomain) {
    requestHeaders.set("x-tenant-host", customDomain);
  }

  let supabaseResponse = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  supabaseResponse.headers.set("Content-Security-Policy", cspHeader);

  const env = getPublicEnv();

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request: {
              headers: requestHeaders,
            },
          });
          supabaseResponse.headers.set("Content-Security-Policy", cspHeader);
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isPublicPath =
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/stitch") ||
    pathname.startsWith("/icons") ||
    pathname.startsWith("/fonts") ||
    pathname === "/offline" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/theme-init.js" ||
    pathname === "/api/health" ||
    pathname === "/api/telemetry/live" ||
    pathname === "/api/webhooks/stripe" ||
    pathname === "/favicon.ico";

  if (!user && !isPublicPath) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2|woff)$).*)",
  ],
};
