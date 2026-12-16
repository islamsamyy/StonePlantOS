import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import QRCode from "qrcode";

let mockLocale: "en" | "ar" = "en";

vi.mock("../app/components/LocaleProvider", () => ({
  useLocale: () => ({
    locale: mockLocale,
    dir: mockLocale === "ar" ? "rtl" : "ltr",
    isRtl: mockLocale === "ar",
    isPending: false,
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    syncPlantDefault: vi.fn(),
    t: (key: string) => key,
    l: (en: string, ar: string) => (mockLocale === "ar" ? ar : en),
  }),
}));

import QrScannerModal, {
  isPermissionDeniedError,
  normalizeScannedQrCode,
} from "../app/components/QrScannerModal";
import QrLabelSheet from "../app/components/QrLabelSheet";

describe("normalizeScannedQrCode", () => {
  it("trims whitespace, strips newlines, and uppercases codes", () => {
    expect(normalizeScannedQrCode("  bnd-01-l01 \n")).toBe("BND-01-L01");
    expect(normalizeScannedQrCode("\tslb-2026-004\r\n")).toBe("SLB-2026-004");
    expect(normalizeScannedQrCode("   ")).toBe("");
  });
});

describe("isPermissionDeniedError", () => {
  it("detects DOMException / Error permission denials", () => {
    expect(isPermissionDeniedError({ name: "NotAllowedError" })).toBe(true);
    expect(isPermissionDeniedError({ name: "PermissionDeniedError" })).toBe(true);
    expect(isPermissionDeniedError({ name: "SecurityError" })).toBe(true);
    expect(isPermissionDeniedError(new Error("NotAllowedError: denied"))).toBe(true);
  });

  it("detects html5-qrcode string permission denial messages", () => {
    expect(
      isPermissionDeniedError(
        "Error getting userMedia, error = NotAllowedError: Permission denied"
      )
    ).toBe(true);
    expect(isPermissionDeniedError("PermissionDeniedError")).toBe(true);
    expect(isPermissionDeniedError("Camera permission denied by user")).toBe(true);
  });

  it("returns false for non-permission errors", () => {
    expect(isPermissionDeniedError({ name: "NotFoundError" })).toBe(false);
    expect(isPermissionDeniedError("Requested device not found")).toBe(false);
    expect(isPermissionDeniedError(null)).toBe(false);
    expect(isPermissionDeniedError(undefined)).toBe(false);
  });
});

describe("QrScannerModal SSR smoke tests", () => {
  beforeEach(() => {
    mockLocale = "en";
  });

  it("returns null (empty markup) when open={false}", () => {
    const html = renderToStaticMarkup(
      <QrScannerModal
        open={false}
        onClose={() => {}}
        onScan={() => {}}
      />
    );
    expect(html).toBe("");
  });

  it("renders cleanly when open={true} with manual code input fallback", () => {
    const html = renderToStaticMarkup(
      <QrScannerModal
        open={true}
        onClose={() => {}}
        onScan={() => {}}
        title="Scan Bundle QR"
        manualPlaceholder="Enter BND-01-L01"
      />
    );

    expect(html).toContain("Scan Bundle QR");
    expect(html).toContain("Enter BND-01-L01");
    expect(html).toContain("<input");
    expect(html).toContain('type="submit"');
  });

  it("renders Arabic labels when locale is ar", () => {
    mockLocale = "ar";
    const html = renderToStaticMarkup(
      <QrScannerModal
        open={true}
        onClose={() => {}}
        onScan={() => {}}
      />
    );

    expect(html).toContain('dir="rtl"');
    expect(html).toContain("مسح رمز QR");
  });
});

describe("QrLabelSheet SSR smoke tests", () => {
  beforeEach(() => {
    mockLocale = "en";
  });

  it("renders each item code, title, subtitle, and print button", () => {
    const html = renderToStaticMarkup(
      <QrLabelSheet
        items={[
          {
            code: "BND-26-001",
            title: "Galala Cream — Bundle #1",
            subtitle: "14 slabs · 42.50 m² · Zone A",
          },
          {
            code: "SLB-26-019",
            title: "Sunny Dark — Slab #19",
          },
        ]}
        onPrint={() => {}}
      />
    );

    expect(html).toContain("BND-26-001");
    expect(html).toContain("Galala Cream — Bundle #1");
    expect(html).toContain("14 slabs · 42.50 m² · Zone A");
    expect(html).toContain("SLB-26-019");
    expect(html).toContain("Sunny Dark — Slab #1");
    expect(html).toContain("<svg");
    expect(html).toContain("Print Labels");

    const expectedQrSize = QRCode.create("BND-26-001", {
      errorCorrectionLevel: "M",
    }).modules.size;
    const expectedViewBoxSize = expectedQrSize + 4 * 2;
    expect(html).toContain(
      `viewBox="0 0 ${expectedViewBoxSize} ${expectedViewBoxSize}"`
    );
  });

  it("renders Arabic print button label when locale is ar", () => {
    mockLocale = "ar";
    const html = renderToStaticMarkup(
      <QrLabelSheet
        items={[{ code: "BND-26-002", title: "رخام جلالة" }]}
      />
    );

    expect(html).toContain('dir="rtl"');
    expect(html).toContain("طباعة الملصقات");
  });
});
