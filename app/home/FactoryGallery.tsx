"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLocale } from "@/app/components/LocaleProvider";

interface FactoryPhoto {
  id: string;
  src: string;
  category: "machines" | "line" | "operations";
  badge: { en: string; ar: string };
  title: { en: string; ar: string };
  caption: { en: string; ar: string };
}

export const FACTORY_PHOTOS: FactoryPhoto[] = [
  {
    id: "multiwire",
    src: "/images/factory/01-multiwire-saw.jpg",
    category: "machines",
    badge: { en: "STATION 02 · MWS-01", ar: "محطة 02 · مالتي واير" },
    title: { en: "Multi-Wire Diamond Saw Cutting Marble Block", ar: "منشار السلك الماسي المتعدد أثناء تقطيع بلوك الرخام" },
    caption: {
      en: "High-speed parallel diamond wires with water cooling mist tracked via 28-channel PLC telemetry.",
      ar: "أسلاك ماسية متوازية بتبريد مائي مراقَبة عبر 28 قناة استشعار PLC كل 5 ثوانٍ.",
    },
  },
  {
    id: "block-yard",
    src: "/images/factory/02-block-yard.jpg",
    category: "line",
    badge: { en: "STATION 01 · BLOCK YARD", ar: "محطة 01 · ساحة البلوكات" },
    title: { en: "Quarry Block Yard & Gantry Crane", ar: "ساحة استلام البلوكات الخام والونش العلوي" },
    caption: {
      en: "Every incoming marble block is registered with landed cost, freight, and squaring dimensions.",
      ar: "تسجيل كل بلوك خام بتكلفة الشراء والنقل والمقاسات الصافية قبل دخول النشر.",
    },
  },
  {
    id: "wire-grooves",
    src: "/images/factory/03-diamond-wire-grooves.jpg",
    category: "machines",
    badge: { en: "DX3623J · 736 GROOVES", ar: "درافيل 736 مجرى" },
    title: { en: "Diamond Wire & Precision Roller Grooves", ar: "السلك الماسي ومجاري الدرافيل الدقيقة" },
    caption: {
      en: "Changsha Beto 736-groove drum tracking, First/Second-use wire wear (m/m²), and Wire Break Guard.",
      ar: "تتبع عمر درافيل الـ 736 مجرى وتآكل السلك الماسي (م/م²) وحارس انقطاع السلك.",
    },
  },
  {
    id: "resin-oven",
    src: "/images/factory/04-resin-oven-line.jpg",
    category: "line",
    badge: { en: "STATION 03 · RESIN & OVEN", ar: "محطة 03 · الإيبوكسي والفرن" },
    title: { en: "Automated Resin, Mesh & Curing Oven Line", ar: "خط المعالجة بالشبك والإيبوكسي وفرن التجفيف" },
    caption: {
      en: "Logs exact epoxy chemical ratios, fiberglass mesh, and oven energy into bundle_cost_kpis.",
      ar: "حساب دقيق لتكلفة الإيبوكسي والشبك وطاقة الفرن وإضافتها تلقائياً لتكلفة المتر المربع.",
    },
  },
  {
    id: "auto-polisher",
    src: "/images/factory/05-auto-polisher.jpg",
    category: "line",
    badge: { en: "STATION 04 · FINISHING", ar: "محطة 04 · الجلاية والتشطيب" },
    title: { en: "Multi-Head Automatic Marble Polisher", ar: "خط الجلاية الأوتوماتيك متعدد الرؤوس" },
    caption: {
      en: "Tracks abrasive wear and automatically redistributes cost if any slab breaks on the line.",
      ar: "تتبع استهلاك أحجار الجلي مع إعادة توزيع تلقائية للتكلفة في حال كسر أي لوح.",
    },
  },
  {
    id: "cnc-bridge",
    src: "/images/factory/06-cnc-bridge-saw.jpg",
    category: "machines",
    badge: { en: "STATION 05 · CNC BRIDGE SAW", ar: "محطة 05 · فريزة CNC" },
    title: { en: "5-Axis CNC Bridge Saw Cut-to-Size", ar: "فريزة CNC خماسية المحاور للتفصيل والمقاسات" },
    caption: {
      en: "Laser-guided diamond disc fabrication with offcut waste absorbed into final order margin.",
      ar: "تفصيل بالليزر وقرص الماس مع احتساب هالك الفريزة داخل صافي ربح الطلبية.",
    },
  },
  {
    id: "slab-gallery",
    src: "/images/factory/07-slab-gallery.jpg",
    category: "operations",
    badge: { en: "EXPORT · QR SLABS", ar: "التصدير · ألواح QR" },
    title: { en: "Polished Marble Slab Warehouse Gallery", ar: "معرض ومخزن ألواح الرخام الجاهزة للتصدير" },
    caption: {
      en: "Fast Bundle Auto-Split for Grade B or 1-click conversion into individual photo + QR export slabs.",
      ar: "تقسيم تلقائي لدرجة B أو تحويل بضغطة زر لألواح فردية بصورة ومقاس صافي وملصق QR.",
    },
  },
  {
    id: "floor-tablet",
    src: "/images/factory/08-floor-tablet-engineer.jpg",
    category: "operations",
    badge: { en: "OFFLINE FLOOR TERMINAL", ar: "تابلت المصنع أوفلاين" },
    title: { en: "Shop-Floor Engineer With Offline QR Tablet", ar: "مهندس المصنع باستخدام تابلت الكاميرا وQR أوفلاين" },
    caption: {
      en: "Glove-friendly /dashboard/floor-terminal scans QR codes via camera and syncs automatically.",
      ar: "شاشة أرض المصنع تعمل أوفلاين بالكامل وتمسح الـ QR بالكاميرا لبدء وإنهاء التشغيلات.",
    },
  },
  {
    id: "plc-console",
    src: "/images/factory/09-plc-console.jpg",
    category: "machines",
    badge: { en: "PLC HISTORIAN · 28CH", ar: "أرشفة PLC · 28 قناة" },
    title: { en: "Saw PLC Control & Live Telemetry Console", ar: "لوحة تحكم PLC وقراءات الاستشعار الحية" },
    caption: {
      en: "Direct 3-block log.CSV ingestion and live edge telemetry for predictive wire break protection.",
      ar: "استيراد مباشر لملفات log.CSV وبث لحظي للقراءات لحماية السلك الماسي.",
    },
  },
  {
    id: "export-crates",
    src: "/images/factory/10-export-crates.jpg",
    category: "operations",
    badge: { en: "ORDER FULFILLMENT", ar: "الشحن والتصدير" },
    title: { en: "Export-Ready Marble Bundles & Timber Crates", ar: "طاولات الرخام المعبأة في صناديق التصدير" },
    caption: {
      en: "Full traceability from quarry block to strapped export container with true Gross Margin %.",
      ar: "تتبع كامل من البلوك الخام حتى حاوية التصدير مع معرفة هامش الربح الحقيقي للطلبية.",
    },
  },
];

export default function FactoryGallery() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [filter, setFilter] = useState<"all" | "machines" | "line" | "operations">("all");
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  const visiblePhotos =
    filter === "all"
      ? FACTORY_PHOTOS
      : FACTORY_PHOTOS.filter((p) => p.category === filter);

  const activePhoto =
    lightboxIdx !== null ? visiblePhotos[lightboxIdx] ?? null : null;

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIdx(null);
      if (e.key === "ArrowRight") {
        setLightboxIdx((i) =>
          i === null ? null : (i + 1) % visiblePhotos.length
        );
      }
      if (e.key === "ArrowLeft") {
        setLightboxIdx((i) =>
          i === null ? null : (i - 1 + visiblePhotos.length) % visiblePhotos.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIdx, visiblePhotos.length]);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || lightboxIdx === null) return;
    const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    setLightboxIdx((i) => {
      if (i === null) return null;
      return delta < 0
        ? (i + 1) % visiblePhotos.length
        : (i - 1 + visiblePhotos.length) % visiblePhotos.length;
    });
  };

  return (
    <div className="space-y-6">
      {/* Illustrative Visuals Notice */}
      <div className="rounded-xl border border-tertiary/40 bg-tertiary/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-primary">
        <div className="flex items-center gap-2 font-semibold">
          <span className="material-symbols-outlined text-[18px] text-tertiary shrink-0">
            info
          </span>
          <span>
            {isAr
              ? "صور توضيحية: تعرض هذه الصور الـ 10 مراحل العمل وأنواع الماكينات عبر المحطات الخمس، وسيتم استبدالها بصور حقيقية من مصنع Maadi Marble."
              : "Illustrative visuals: These 10 images illustrate the 5-station workflow and equipment types; real plant photography from Maadi Marble is being added."}
          </span>
        </div>
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-tertiary shrink-0">
          {isAr ? "عرض توضيحي" : "ILLUSTRATIVE"}
        </span>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", en: "All 10 Photos", ar: "جميع الصور (10)" },
            { id: "machines", en: "Diamond Machines & PLC", ar: "ماكينات الماس والـ PLC" },
            { id: "line", en: "5-Station Line", ar: "خط الـ 5 محطات" },
            { id: "operations", en: "Floor Tablet & Export", ar: "أرض المصنع والتصدير" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setFilter(tab.id);
              setLightboxIdx(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
              filter === tab.id
                ? "bg-primary text-on-primary border-primary shadow-sm"
                : "bg-surface-container text-primary border-outline/40 hover:border-primary"
            }`}
          >
            {isAr ? tab.ar : tab.en}
          </button>
        ))}
      </div>

      {/* Editorial 10-Photo Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visiblePhotos.map((photo, idx) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setLightboxIdx(idx)}
            className={`group relative rounded-2xl border border-outline/40 bg-surface-container overflow-hidden text-start shadow-md hover:border-tertiary/70 transition-all hover:-translate-y-0.5 cursor-pointer ${
              idx === 0 && filter === "all" ? "sm:col-span-2 lg:col-span-2" : ""
            }`}
          >
            <div
              className={`relative w-full overflow-hidden bg-surface ${
                idx === 0 && filter === "all" ? "aspect-[16/9] sm:aspect-[21/10]" : "aspect-[16/10]"
              }`}
            >
              <Image
                src={photo.src}
                alt={isAr ? photo.title.ar : photo.title.en}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

              <span className="absolute top-3 start-3 inline-flex items-center gap-1.5 rounded-full bg-black/75 backdrop-blur-sm border border-white/20 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
                {isAr ? photo.badge.ar : photo.badge.en}
              </span>
              <span className="absolute top-3 end-3 rounded-full bg-black/75 backdrop-blur-sm border border-white/20 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-white/85">
                {isAr ? "توضيحية" : "Illustrative"}
              </span>

              <div className="absolute bottom-0 inset-x-0 p-4 space-y-1">
                <h3 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  {isAr ? photo.title.ar : photo.title.en}
                </h3>
                <p className="text-xs text-white/85 line-clamp-2 leading-relaxed">
                  {isAr ? photo.caption.ar : photo.caption.en}
                </p>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Interactive Lightbox Modal */}
      {activePhoto && lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxIdx(null)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-panel-enter"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl rounded-2xl border border-white/20 bg-[#0a0a0a] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/15">
              <span className="font-mono text-xs font-bold text-tertiary">
                {lightboxIdx + 1} / {visiblePhotos.length} ·{" "}
                {isAr ? activePhoto.badge.ar : activePhoto.badge.en} ·{" "}
                {isAr ? "صورة توضيحية" : "ILLUSTRATIVE"}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label={isAr ? "إغلاق" : "Close"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="relative aspect-[16/9] w-full bg-black">
              <Image
                src={activePhoto.src}
                alt={isAr ? activePhoto.title.ar : activePhoto.title.en}
                fill
                sizes="100vw"
                className="object-cover"
                priority
              />
            </div>

            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h4 className="font-display text-base sm:text-lg font-bold text-white">
                  {isAr ? activePhoto.title.ar : activePhoto.title.en}
                </h4>
                <p className="text-xs sm:text-sm text-white/80">
                  {isAr ? activePhoto.caption.ar : activePhoto.caption.en}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx(
                      (lightboxIdx - 1 + visiblePhotos.length) % visiblePhotos.length
                    )
                  }
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/25 text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {isAr ? "chevron_right" : "chevron_left"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((lightboxIdx + 1) % visiblePhotos.length)
                  }
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/25 text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {isAr ? "chevron_left" : "chevron_right"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
