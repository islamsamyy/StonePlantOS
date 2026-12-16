"use client";

import React from "react";
import QRCode from "qrcode";
import { Printer, QrCode } from "lucide-react";
import { useLocale } from "./LocaleProvider";

export interface QrLabelItem {
  code: string;
  title: string;
  subtitle?: string;
}

export interface QrLabelSheetProps {
  items: Array<QrLabelItem>;
  onPrint?: () => void;
}

function buildQrSvgPath(code: string): { size: number; path: string } | null {
  const value = code.trim();
  if (!value) return null;

  try {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const quietZone = 4;
    const segments: string[] = [];

    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.modules.get(row, col)) {
          segments.push(`M${col + quietZone},${row + quietZone}h1v1h-1z`);
        }
      }
    }

    return {
      size: count + quietZone * 2,
      path: segments.join(""),
    };
  } catch {
    return null;
  }
}

function QrSvg({ code }: { code: string }) {
  const svgData = buildQrSvgPath(code);

  if (!svgData) {
    return (
      <div
        aria-label={code}
        className="flex h-24 w-24 shrink-0 items-center justify-center rounded-md border border-neutral-300 bg-neutral-100 text-neutral-500"
      >
        <QrCode className="h-8 w-8" aria-hidden="true" />
      </div>
    );
  }

  return (
    <svg
      role="img"
      aria-label={code}
      viewBox={`0 0 ${svgData.size} ${svgData.size}`}
      shapeRendering="crispEdges"
      className="h-24 w-24 shrink-0 rounded-sm border border-neutral-200 bg-white"
    >
      <rect width={svgData.size} height={svgData.size} fill="#ffffff" />
      <path d={svgData.path} fill="#000000" />
    </svg>
  );
}

export function QrLabelSheet({ items, onPrint }: QrLabelSheetProps) {
  const { l, dir } = useLocale();

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
    onPrint?.();
  };

  return (
    <section dir={dir} className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container p-3">
        <div className="flex items-center gap-2 text-sm text-on-surface">
          <QrCode className="h-4 w-4 text-secondary" aria-hidden="true" />
          <span className="font-medium">
            {l(
              `${items.length} QR ${items.length === 1 ? "Label" : "Labels"}`,
              `${items.length} ملصق QR`
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          disabled={items.length === 0}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-secondary px-4 text-xs font-semibold text-on-secondary shadow-sm hover:bg-secondary-fixed disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>{l("Print Labels", "طباعة الملصقات")}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          {l(
            "No labels selected to print.",
            "لا توجد ملصقات محددة للطباعة."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-3">
          {items.map((item, idx) => (
            <article
              key={`${item.code}-${idx}`}
              className="flex items-center gap-3 rounded-xl border border-outline-variant bg-white p-3 text-neutral-950 shadow-xs break-inside-avoid print:rounded-none print:border-neutral-400 print:shadow-none"
            >
              <QrSvg code={item.code} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-mono text-xs font-bold tracking-wide text-neutral-950">
                  {item.code}
                </p>
                <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-neutral-900">
                  {item.title}
                </h3>
                {item.subtitle ? (
                  <p className="line-clamp-2 text-xs text-neutral-600">
                    {item.subtitle}
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default QrLabelSheet;
