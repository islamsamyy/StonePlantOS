"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Camera, Keyboard, QrCode, X } from "lucide-react";
import { useLocale } from "./LocaleProvider";

export interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  title?: string;
  manualPlaceholder?: string;
}

type CameraStatus = "initializing" | "scanning" | "denied" | "unavailable";

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

/**
 * Normalizes a scanned or manually typed QR code string:
 * strips control/newline characters, trims whitespace, and uppercases.
 */
export function normalizeScannedQrCode(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, "").trim().toUpperCase();
}

function matchesPermissionDeniedText(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("notallowederror") ||
    lower.includes("permissiondeniederror") ||
    lower.includes("securityerror") ||
    lower.includes("permission denied")
  );
}

export function isPermissionDeniedError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === "string") {
    return matchesPermissionDeniedText(err);
  }
  if (typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name) : "";
  if (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    name === "SecurityError"
  ) {
    return true;
  }
  const message =
    "message" in err ? String((err as { message?: unknown }).message) : "";
  return matchesPermissionDeniedText(message);
}

export function QrScannerModal({
  open,
  onClose,
  onScan,
  title,
  manualPlaceholder,
}: QrScannerModalProps) {
  const { l, dir } = useLocale();
  const [manualCode, setManualCode] = useState("");
  const [cameraStatus, setCameraStatus] =
    useState<CameraStatus>("initializing");
  const [usingNativeDetector, setUsingNativeDetector] = useState(false);

  const regionRawId = useId();
  const html5RegionId = `qr-reader-${regionRawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const nativeStreamRef = useRef<MediaStream | null>(null);
  const onScanRef = useRef(onScan);
  const handledScanRef = useRef(false);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!open || !usingNativeDetector) return;
    const video = videoRef.current;
    const stream = nativeStreamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    void video.play().catch(() => undefined);
  }, [open, usingNativeDetector, cameraStatus]);

  const emitScan = useCallback((rawValue: string) => {
    if (handledScanRef.current) return;
    const normalized = normalizeScannedQrCode(rawValue);
    if (!normalized) return;
    handledScanRef.current = true;
    onScanRef.current(normalized);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      handledScanRef.current = false;
      return;
    }

    handledScanRef.current = false;
    let cancelled = false;
    let rafId: number | null = null;
    let mediaStream: MediaStream | null = null;
    let html5Scanner: {
      isScanning: boolean;
      stop: () => Promise<void>;
      clear: () => void;
    } | null = null;

    const cleanupResources = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (mediaStream) {
        for (const track of mediaStream.getTracks()) {
          track.stop();
        }
        mediaStream = null;
      }
      nativeStreamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (html5Scanner) {
        const instance = html5Scanner;
        html5Scanner = null;
        void (async () => {
          try {
            if (instance.isScanning) {
              await instance.stop();
            }
          } catch {
            // Ignore errors if scanner is not in SCANNING/PAUSED state
          }
          try {
            instance.clear();
          } catch {
            // Ignore cleanup errors when scanner was not started
          }
        })();
      }
    };

    const startScanner = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        if (!cancelled) {
          setUsingNativeDetector(false);
          setCameraStatus("unavailable");
        }
        return;
      }

      setCameraStatus("initializing");

      const BarcodeDetectorCtor = (
        typeof window !== "undefined"
          ? (
              window as unknown as {
                BarcodeDetector?: BarcodeDetectorConstructorLike;
              }
            ).BarcodeDetector
          : undefined
      );

      let canUseNative = Boolean(BarcodeDetectorCtor);
      if (canUseNative && BarcodeDetectorCtor?.getSupportedFormats) {
        try {
          const formats = await BarcodeDetectorCtor.getSupportedFormats();
          if (!formats.includes("qr_code")) {
            canUseNative = false;
          }
        } catch {
          canUseNative = false;
        }
      }

      if (canUseNative && BarcodeDetectorCtor) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
          });
          if (cancelled) {
            for (const track of stream.getTracks()) track.stop();
            return;
          }
          mediaStream = stream;
          nativeStreamRef.current = stream;
          setUsingNativeDetector(true);
          setCameraStatus("scanning");

          const video = videoRef.current;
          if (video) {
            video.srcObject = stream;
            await video.play().catch(() => undefined);
          }

          const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
          let detecting = false;

          const tick = () => {
            if (cancelled || handledScanRef.current) return;
            const currentVideo = videoRef.current;
            if (
              currentVideo &&
              currentVideo.readyState >= 2 &&
              !detecting
            ) {
              detecting = true;
              void detector
                .detect(currentVideo)
                .then((codes) => {
                  const first = codes.find((item) =>
                    Boolean(item.rawValue && normalizeScannedQrCode(item.rawValue))
                  );
                  if (first?.rawValue && !cancelled) {
                    emitScan(first.rawValue);
                    cleanupResources();
                  }
                })
                .catch(() => undefined)
                .finally(() => {
                  detecting = false;
                });
            }
            rafId = requestAnimationFrame(tick);
          };

          rafId = requestAnimationFrame(tick);
          return;
        } catch (err) {
          cleanupResources();
          if (isPermissionDeniedError(err)) {
            if (!cancelled) {
              setUsingNativeDetector(false);
              setCameraStatus("denied");
            }
            return;
          }
          // Fall through to html5-qrcode if native BarcodeDetector fails
        }
      }

      try {
        setUsingNativeDetector(false);
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;

        const scanner = new Html5Qrcode(html5RegionId, { verbose: false });

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (!cancelled) {
              emitScan(decodedText);
              cleanupResources();
            }
          },
          () => {
            // Per-frame decode miss is expected while scanning
          }
        );

        html5Scanner = scanner;

        if (!cancelled) {
          setCameraStatus("scanning");
        } else {
          cleanupResources();
        }
      } catch (err) {
        cleanupResources();
        if (!cancelled) {
          setCameraStatus(
            isPermissionDeniedError(err) ? "denied" : "unavailable"
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      cleanupResources();
    };
  }, [open, html5RegionId, emitScan]);

  if (!open) return null;

  const resolvedTitle = title ?? l("Scan QR Code", "مسح رمز QR");
  const resolvedPlaceholder =
    manualPlaceholder ??
    l(
      "Enter slab or bundle code (e.g. BND-01-L01)",
      "أدخل كود اللوح أو الربطة (مثال: BND-01-L01)"
    );

  const handleManualSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = normalizeScannedQrCode(manualCode);
    if (!normalized) return;
    setManualCode("");
    onScan(normalized);
  };

  const statusMessage =
    cameraStatus === "scanning"
      ? l(
          "Point camera at the QR label on the slab or bundle.",
          "وجّه الكاميرا نحو ملصق رمز QR على اللوح أو الربطة."
        )
      : cameraStatus === "denied"
        ? l(
            "Camera permission was denied. Enter the code manually below.",
            "تم رفض إذن الكاميرا. أدخل الكود يدوياً بالأسفل."
          )
        : cameraStatus === "unavailable"
          ? l(
              "Camera scanner unavailable on this device. Use manual code entry below.",
              "ماسح الكاميرا غير متاح على هذا الجهاز. استخدم الإدخال اليدوي بالأسفل."
            )
          : l("Starting camera...", "جارٍ تشغيل الكاميرا...");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-container p-5 text-on-surface shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-outline-variant/60 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-secondary">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="truncate text-base font-semibold text-on-surface">
              {resolvedTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={l("Close", "إغلاق")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="relative overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
            {cameraStatus === "denied" || cameraStatus === "unavailable" ? (
              <div className="flex min-h-[160px] flex-col items-center justify-center gap-2 p-5 text-center">
                <AlertCircle
                  className="h-8 w-8 text-warning"
                  aria-hidden="true"
                />
                <p className="text-xs text-on-surface-variant max-w-xs">
                  {statusMessage}
                </p>
              </div>
            ) : (
              <div className="relative min-h-[220px] w-full bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={
                    usingNativeDetector
                      ? "h-[220px] w-full object-cover"
                      : "hidden"
                  }
                />
                <div
                  id={html5RegionId}
                  className={
                    usingNativeDetector ? "hidden" : "min-h-[220px] w-full"
                  }
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-black/65 px-3 py-1.5 text-[11px] text-white">
                  <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2.5">
            <label
              htmlFor="qr-manual-code-input"
              className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant"
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {l("Manual Code Entry", "إدخال الكود يدوياً")}
              </span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="qr-manual-code-input"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={resolvedPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="flex h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              />
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-secondary px-4 text-xs font-semibold text-on-secondary shadow-sm hover:bg-secondary-fixed cursor-pointer"
              >
                {l("Submit", "تأكيد")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default QrScannerModal;
