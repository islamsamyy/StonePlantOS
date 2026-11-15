import Image from "next/image";

interface MaadiLogoProps {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  className?: string;
}

export default function MaadiLogo({
  size = "md",
  showSubtitle = false,
  className = "",
}: MaadiLogoProps) {
  const dimensions =
    size === "sm"
      ? { width: 100, height: 42, pad: "px-2 py-1" }
      : size === "lg"
      ? { width: 168, height: 70, pad: "px-3.5 py-2" }
      : { width: 132, height: 55, pad: "px-2.5 py-1.5" };

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <div
        className={`bg-white/95 rounded-lg ${dimensions.pad} shadow-sm ring-1 ring-white/20 flex items-center justify-center shrink-0`}
      >
        <Image
          src="/maadi-logo.png"
          alt="Maadi Marble"
          width={dimensions.width}
          height={dimensions.height}
          className="object-contain h-auto w-auto max-h-11"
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

