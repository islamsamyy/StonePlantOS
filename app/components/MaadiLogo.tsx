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
  const src = logoUrl || config.logo_url || "/stoneplant-logo.png";
  const alt = altText || config.company_name || "StonePlant OS";
  const title = titleText || config.platform_title || "StonePlant OS";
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
        className={`object-contain h-auto w-auto logo-theme-adaptive ${maxH}`}
      />
    ) : (
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={`object-contain h-auto w-auto logo-theme-adaptive ${maxH}`}
        style={{ width: "auto", height: "auto" }}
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
        {renderImg(160, 66, "max-h-14")}
      </div>
    );
  }

  if (variant === "section") {
    return (
      <div className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
        {renderImg(84, 35, "max-h-7")}
        {sectionLabel && (
          <span className="font-label-sm text-[10px] font-semibold uppercase tracking-wider text-outline pe-1">
            {sectionLabel}
          </span>
        )}
      </div>
    );
  }

  const dimensions =
    size === "xs"
      ? { width: 96, height: 40, maxH: "max-h-8" }
      : size === "sm"
      ? { width: 116, height: 48, maxH: "max-h-10" }
      : size === "lg"
      ? { width: 192, height: 80, maxH: "max-h-16" }
      : { width: 144, height: 60, maxH: "max-h-12" };

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <div className="flex items-center justify-center shrink-0">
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
