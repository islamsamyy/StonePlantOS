"use client";

import Image from "next/image";
import { usePlatformConfig } from "./PlatformConfigProvider";

interface MaadiLogoProps {
  size?: "xs" | "sm" | "md" | "lg";
  variant?: "badge" | "section" | "watermark";
  sectionLabel?: string;
  showSubtitle?: boolean;
  className?: string;
  logoUrl?: string;
  altText?: string;
  titleText?: string;
  subtitleText?: string;
}

export default function MaadiLogo({
  size = "md",
  variant = "badge",
  sectionLabel,
  showSubtitle = false,
  className = "",
  logoUrl,
  altText,
  titleText,
  subtitleText,
}: MaadiLogoProps) {
  const { config } = usePlatformConfig();
  const src = logoUrl || config.logo_url || "/maadi-logo.png";
  const alt = altText || config.company_name || "Maadi Marble";
  const title = titleText || config.platform_title || "WireCut OS";
  const subtitle = subtitleText || config.platform_subtitle || "Multi-Wire Saw ERP";
  const isExternal = /^https?:\/\//i.test(src);

  const renderImg = (width: number, height: number, maxH: string, priority = false) =>
    isExternal ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={`object-contain h-auto w-auto ${maxH}`}
      />
    ) : (
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={`object-contain h-auto w-auto ${maxH}`}
        priority={priority}
      />
    );

  if (variant === "watermark") {
    if (!config.appearance_config.show_watermark) return null;
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none select-none opacity-[0.06] dark:opacity-[0.07] ${className}`}
      >
        <div className="bg-white/90 rounded-xl px-3 py-1.5 shadow-sm">
          {renderImg(160, 66, "max-h-14")}
        </div>
      </div>
    );
  }

  if (variant === "section") {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-lg bg-surface-container-lowest/90 border border-outline-variant/70 px-2 py-1 shadow-xs shrink-0 ${className}`}
      >
        <div className="bg-white rounded px-1.5 py-0.5 flex items-center justify-center ring-1 ring-slate-900/10">
          {renderImg(72, 30, "max-h-5")}
        </div>
        {sectionLabel && (
          <span className="font-label-sm text-[10px] font-semibold uppercase tracking-wider text-outline pr-1">
            {sectionLabel}
          </span>
        )}
      </div>
    );
  }

  const dimensions =
    size === "xs"
      ? { width: 76, height: 32, pad: "px-1.5 py-0.5", maxH: "max-h-6" }
      : size === "sm"
      ? { width: 100, height: 42, pad: "px-2 py-1", maxH: "max-h-8" }
      : size === "lg"
      ? { width: 168, height: 70, pad: "px-3.5 py-2", maxH: "max-h-14" }
      : { width: 132, height: 55, pad: "px-2.5 py-1.5", maxH: "max-h-11" };

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <div
        className={`bg-white rounded-lg ${dimensions.pad} shadow-sm ring-1 ring-slate-900/10 dark:ring-white/20 flex items-center justify-center shrink-0`}
      >
        {renderImg(dimensions.width, dimensions.height, dimensions.maxH, true)}
      </div>
      {showSubtitle && (
        <div className="flex flex-col min-w-0">
          <span className="font-headline-sm text-headline-sm font-semibold text-primary tracking-tight leading-tight">
            {title}
          </span>
          <span className="font-label-sm text-label-sm uppercase text-outline tracking-wider">
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
}
