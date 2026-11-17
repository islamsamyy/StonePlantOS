import Image from "next/image";

interface MaadiLogoProps {
  size?: "xs" | "sm" | "md" | "lg";
  variant?: "badge" | "section" | "watermark";
  sectionLabel?: string;
  showSubtitle?: boolean;
  className?: string;
}

export default function MaadiLogo({
  size = "md",
  variant = "badge",
  sectionLabel,
  showSubtitle = false,
  className = "",
}: MaadiLogoProps) {
  if (variant === "watermark") {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none select-none opacity-[0.06] dark:opacity-[0.07] ${className}`}
      >
        <div className="bg-white/90 rounded-xl px-3 py-1.5 shadow-sm">
          <Image
            src="/maadi-logo.png"
            alt=""
            width={160}
            height={66}
            className="object-contain h-auto w-auto max-h-14"
          />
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
          <Image
            src="/maadi-logo.png"
            alt="Maadi Marble"
            width={72}
            height={30}
            className="object-contain h-auto w-auto max-h-5"
          />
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
        <Image
          src="/maadi-logo.png"
          alt="Maadi Marble"
          width={dimensions.width}
          height={dimensions.height}
          className={`object-contain h-auto w-auto ${dimensions.maxH}`}
          priority
        />
      </div>
      {showSubtitle && (
        <div className="flex flex-col min-w-0">
          <span className="font-headline-sm text-headline-sm font-semibold text-primary tracking-tight leading-tight">
            WireCut OS
          </span>
          <span className="font-label-sm text-label-sm uppercase text-outline tracking-wider">
            Multi-Wire Saw ERP
          </span>
        </div>
      )}
    </div>
  );
}
