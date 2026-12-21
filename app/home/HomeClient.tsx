"use client";

import { useState } from "react";
import Link from "next/link";
import MaadiLogo from "@/app/components/MaadiLogo";
import LanguageSwitcher from "@/app/components/LanguageSwitcher";
import ThemeToggle from "@/app/components/ThemeToggle";
import { useLocale } from "@/app/components/LocaleProvider";
import PlantDigitalTwin from "./PlantDigitalTwin";
import SystemArchitecture3D from "./SystemArchitecture3D";
import ProductionLineShowcase from "./ProductionLineShowcase";
import FactoryGallery from "./FactoryGallery";
import BreakthroughsCarousel from "./BreakthroughsCarousel";
import RoiCalculator from "./RoiCalculator";
import Reveal from "./Reveal";
import ScrollExperience from "./ScrollExperience";
import { MagicCard, NumberTicker } from "./MagicUi";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  BLOCK_JOURNEY_STEPS,
  COMPARISON_FEATURES,
  DETAILED_CAPABILITY_MODULES,
  ESTIMATED_SAVINGS_ROWS,
  FAQ_ITEMS,
  FORMULAS,
  HERO_COPY,
  MODULE_GROUPS,
  NAV_LINKS,
  PERSONAS,
  PRICING_TIERS,
  PROOF_BAR_ITEMS,
  RBAC_ROLES,
  pickText,
} from "./content";

export interface HomeBranding {
  logoUrl?: string;
  companyName?: string;
  platformTitle?: string;
  platformSubtitle?: string;
}

function CornerCrosshairs() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none select-none hidden lg:flex items-center justify-center absolute -top-[9px] -start-[9px] h-[17px] w-[17px] text-primary/50 font-mono text-xs leading-none"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none select-none hidden lg:flex items-center justify-center absolute -top-[9px] -end-[9px] h-[17px] w-[17px] text-primary/50 font-mono text-xs leading-none"
      >
        +
      </span>
    </>
  );
}

function StatusCell({
  state,
  isAr,
  highlight = false,
}: {
  state: "yes" | "partial" | "no";
  isAr: boolean;
  highlight?: boolean;
}) {
  if (state === "yes") {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono text-xs font-bold ${
          highlight ? "text-tertiary" : "text-primary"
        }`}
      >
        <span className="material-symbols-outlined text-[19px]">check_circle</span>
        <span className="sr-only">{isAr ? "مدعوم بالكامل" : "Full support"}</span>
      </span>
    );
  }
  if (state === "partial") {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-warning">
        <span className="material-symbols-outlined text-[16px]">radio_button_partial</span>
        <span>{isAr ? "جزئي" : "Partial"}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center text-on-surface/40">
      <span className="material-symbols-outlined text-[18px]">close</span>
      <span className="sr-only">{isAr ? "غير مدعوم" : "Not supported"}</span>
    </span>
  );
}

export default function HomeClient({
  isAuthenticated,
  branding,
}: {
  isAuthenticated: boolean;
  branding: HomeBranding;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [audienceFilter, setAudienceFilter] = useState<"all" | "manufacturers" | "engineers">("all");
  const [activeModuleGroupId, setActiveModuleGroupId] = useState<string>(MODULE_GROUPS[0].id);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryHref = isAuthenticated ? "/dashboard" : "/login";
  const primaryLabel = isAuthenticated
    ? pickText(HERO_COPY.ctaDashboard, locale)
    : pickText(HERO_COPY.ctaSignIn, locale);
  const navCtaLabel = isAuthenticated
    ? isAr
      ? "لوحة القيادة"
      : "Dashboard"
    : isAr
    ? "ابدأ الآن"
    : "Get Started";

  const visiblePersonas =
    audienceFilter === "all"
      ? PERSONAS
      : PERSONAS.filter((p) => p.id === audienceFilter);

  return (
    <TooltipProvider delayDuration={180}>
    <div className="home-engineering-theme eng-grid-bg min-h-screen bg-surface text-on-surface flex flex-col selection:bg-tertiary/30 overflow-x-clip">
      <ScrollExperience />
      {/* Clean Single-Row Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-outline/40 bg-surface/95 backdrop-blur-md">
        <div aria-hidden="true" className="eng-hazard-bar h-1 w-full" />
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
            <MaadiLogo
              size="xs"
              logoUrl="/stoneplant-logo.png"
              altText={branding.companyName || "StonePlant OS"}
              titleText={branding.platformTitle || "StonePlant OS"}
              subtitleText={branding.platformSubtitle}
            />
            <span className="font-display font-bold text-base text-primary tracking-tight whitespace-nowrap">
              StonePlant OS
            </span>
          </Link>

          <nav
            aria-label={isAr ? "التنقل الرئيسي" : "Primary navigation"}
            className="hidden lg:flex items-center gap-6"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-on-surface hover:text-tertiary transition-colors whitespace-nowrap"
              >
                {pickText(item.label, locale)}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher variant="pill" />
            <ThemeToggle variant="pill" />
            <Link
              href={primaryHref}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-tertiary text-on-tertiary text-sm font-bold hover:brightness-105 transition-all shadow-sm whitespace-nowrap shrink-0"
            >
              <span>{navCtaLabel}</span>
              <span className="material-symbols-outlined text-[16px]">
                {isAr ? "arrow_back" : "arrow_forward"}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={isAr ? "القائمة" : "Toggle menu"}
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg border border-outline/40 bg-surface-container text-primary cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">
                {mobileMenuOpen ? "close" : "menu"}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-outline/30 bg-surface-container px-4 py-4 space-y-3 animate-panel-enter">
            <div className="flex flex-col gap-2">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 text-sm font-medium text-primary hover:text-tertiary"
                >
                  {pickText(item.label, locale)}
                </a>
              ))}
            </div>
            <Link
              href={primaryHref}
              onClick={() => setMobileMenuOpen(false)}
              className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-primary text-on-primary text-sm font-semibold"
            >
              <span>{primaryLabel}</span>
            </Link>
          </div>
        )}
      </header>

      {/* Main Architectural Grid Container */}
      <main className="flex-1">
        <div className="w-full">
          {/* 1. HERO SECTION */}
          <section className="relative overflow-hidden border-b border-outline/40 px-5 sm:px-8 lg:px-14 pt-8 pb-10 sm:pt-10 sm:pb-12">

            <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-tertiary/60 bg-surface-container px-4 py-1.5 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-tertiary animate-pulse shrink-0" />
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-primary">
                  {pickText(HERO_COPY.eyebrow, locale)}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-primary leading-[1.15]">
                {pickText(HERO_COPY.titleLead, locale)}{" "}
                <span className="text-tertiary">
                  {pickText(HERO_COPY.titleHighlight, locale)}
                </span>
              </h1>

              <p className="max-w-3xl mx-auto text-base sm:text-lg text-on-surface leading-relaxed font-normal">
                {pickText(HERO_COPY.subtitle, locale)}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  href={primaryHref}
                  className="group inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl bg-tertiary text-on-tertiary text-sm sm:text-base font-extrabold hover:brightness-105 transition-all duration-200 shadow-md hover:shadow-xl hover:-translate-y-0.5 whitespace-nowrap"
                >
                  <span>{primaryLabel}</span>
                  <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1">
                    {isAr ? "arrow_back" : "arrow_forward"}
                  </span>
                </Link>
                <a
                  href="#production-line"
                  className="group inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl border-2 border-tertiary/60 bg-surface-container text-primary text-sm sm:text-base font-bold hover:bg-tertiary/15 hover:border-tertiary transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[19px] text-tertiary transition-transform duration-200 group-hover:scale-110">
                    conveyor_belt
                  </span>
                  <span>{pickText(HERO_COPY.ctaExplore, locale)}</span>
                </a>
                <a
                  href="#roi-calculator"
                  className="group inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl border border-outline/50 bg-surface-container text-primary text-sm font-semibold hover:border-primary hover:-translate-y-0.5 transition-all duration-200 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:scale-110">calculate</span>
                  <span>{pickText(HERO_COPY.ctaRoi, locale)}</span>
                </a>
              </div>

              <p className="font-mono text-xs font-medium text-on-surface/85 pt-1">
                {pickText(HERO_COPY.trustLine, locale)}
              </p>

              <div className="inline-flex items-center gap-2 rounded-xl border border-tertiary/40 bg-surface-container/90 px-3.5 py-2 text-xs text-on-surface shadow-sm">
                <span className="h-2 w-2 rounded-full bg-tertiary shrink-0" />
                <span>
                  {isAr
                    ? "تشغيل فعلي في مصنع Maadi Marble: جانب العمليات يعمل ويُعتمد عليه في التشغيلات القادمة، مع استكمال تنفيذ وحدات المخازن والحسابات."
                    : "Live at Maadi Marble: operations side is live and used for upcoming operations; warehouse & accounting modules are in active rollout."}
                </span>
              </div>

              {/* Proof Bar */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 text-start">
                {PROOF_BAR_ITEMS.map((item) => (
                  <div
                    key={item.value}
                    className="rounded-xl border border-outline/40 bg-surface-container px-4 py-3 space-y-0.5"
                  >
                    <p className="font-mono text-lg sm:text-xl font-extrabold text-tertiary" dir="ltr">
                      {item.value}
                    </p>
                    <p className="text-xs font-medium text-on-surface leading-snug">
                      {pickText(item.label, locale)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive 3D Isometric Stone Plant Digital Twin */}
            <Reveal className="relative z-10 mt-8 w-full space-y-6" delayMs={80}>
              <PlantDigitalTwin />
              <SystemArchitecture3D />
            </Reveal>
          </section>

          {/* 2. REVENUE & GROWTH PILLARS (ANIMATED NUMBER COUNTERS) */}
          <section className="relative border-b border-outline/35">
            <CornerCrosshairs />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-outline/35">
              <MagicCard className="bg-surface-container hover:bg-surface-container-high transition-colors">
                <div className="p-6 sm:p-7 space-y-2.5">
                  <span className="inline-block font-mono text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded border border-outline/40 bg-surface text-primary">
                    {isAr ? "نمو إيرادات تقديري (نموذج)" : "MODELED REVENUE LIFT"}
                  </span>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-tertiary" dir="ltr">
                    +<NumberTicker value={14} />% – <NumberTicker value={22} />%
                  </p>
                  <h2 className="font-display text-base font-bold text-primary leading-snug">
                    {isAr ? "مزيد من الأمتار المربعة عبر الـ 5 محطات" : "More Billable m² Across All 5 Stations"}
                  </h2>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {isAr
                      ? "استعد ساعات التوقف المخفية في النشر والمعالجة والجلي والفريزة، وحوّل ماكيناتك الحالية إلى إيرادات شهرية أعلى دون شراء معدات جديدة."
                      : "Recover hidden downtime in sawing, curing, polishing, and CNC—turning existing machines into higher monthly revenue without new capex."}
                  </p>
                </div>
              </MagicCard>

              <MagicCard className="bg-surface-container hover:bg-surface-container-high transition-colors">
                <div className="p-6 sm:p-7 space-y-2.5">
                  <span className="inline-block font-mono text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded border border-outline/40 bg-surface text-primary">
                    {isAr ? "خفض تكاليف تقديري (نموذج)" : "MODELED COST COMPRESSION"}
                  </span>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-tertiary" dir="ltr">
                    −<NumberTicker value={10} />% – <NumberTicker value={18} />%
                  </p>
                  <h2 className="font-display text-base font-bold text-primary leading-snug">
                    {isAr ? "خفض هدر السلك والإيبوكسي وأحجار الجلي" : "Lower Wire, Epoxy & Abrasive Spend"}
                  </h2>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {isAr
                      ? "تتبّع تآكل السلك الماسي، وتنبيهات حارس السلك، ونسب الإيبوكسي، وأحجار الجلي لكل نوع حجر بدقة."
                      : "Track diamond wire wear (m/m²), Wire Break Guard alerts, epoxy chemical ratios, and polishing abrasives per stone variety."}
                  </p>
                </div>
              </MagicCard>

              <MagicCard className="bg-surface-container hover:bg-surface-container-high transition-colors">
                <div className="p-6 sm:p-7 space-y-2.5">
                  <span className="inline-block font-mono text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded border border-outline/40 bg-surface text-primary">
                    {isAr ? "هامش ربح بعد الكسر" : "BREAKAGE-ADJUSTED MARGIN"}
                  </span>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-tertiary" dir="ltr">
                    {isAr ? "معدّل بعد الكسر" : "Breakage-Adj."}
                  </p>
                  <h2 className="font-display text-base font-bold text-primary leading-snug">
                    {isAr ? "صفر مفاجآت من الكسر وهالك الفريزة" : "Zero Blind Spots From Breakage or Waste"}
                  </h2>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {isAr
                      ? "إعادة توزيع تلقائية لتكلفة الألواح المكسورة وهالك الفريزة على الأمتار السليمة لتعرف هامش الربح الحقيقي لكل طلبية."
                      : "Automatic SQL cost redistribution absorbs cracked slabs and CNC offcuts into remaining intact m² so every quote defends real net profit."}
                  </p>
                </div>
              </MagicCard>

              <MagicCard className="bg-surface-container hover:bg-surface-container-high transition-colors">
                <div className="p-6 sm:p-7 space-y-2.5">
                  <span className="inline-block font-mono text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded border border-outline/40 bg-surface text-primary">
                    {isAr ? "توسع SaaS مرن" : "MODULAR SAAS SCALE"}
                  </span>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-tertiary" dir="ltr">
                    <NumberTicker value={5} /> {isAr ? "محطات" : "Stations"}
                  </p>
                  <h2 className="font-display text-base font-bold text-primary leading-snug">
                    {isAr ? "فعّل المراحل حسب حجم مصنعك" : "Toggle Any Stage via PlatformConfig"}
                  </h2>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {isAr
                      ? "شغّله لمصنع مالتي واير فقط، أو ورشة جلي وفريزة، أو مجموعة مصانع متكاملة على منصة واحدة تعمل أوفلاين."
                      : "Deploy for a single Multi-Wire saw, a Polishing/Bridge-Saw workshop, or a multi-plant enterprise—all on one offline-ready platform."}
                  </p>
                </div>
              </MagicCard>
            </div>
          </section>

          {/* 3. INTERACTIVE 5-STATION PRODUCTION LINE & BREAKAGE COST SIMULATOR */}
          <section
            id="production-line"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr
                    ? "01 · خط إنتاج متكامل من 5 محطات (STONEPLANT OS)"
                    : "01 · 5-STATION END-TO-END STONE PRODUCTION LINE"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "تتبّع الحجر والتكلفة التراكمية من البلوك الخام حتى الفريزة."
                    : "Track Every Stone & Cumulative Dollar From Block Yard to CNC."}
                </h2>
                <p className="text-sm sm:text-base text-on-surface leading-relaxed">
                  {isAr
                    ? "اسحب أو انقر بين المحطات الخمس وجرّب محاكاة كسر الألواح في الجلاية لترى كيف تعيد عروض SQL توزيع التكلفة على الأمتار السليمة تلقائياً."
                    : "Swipe or click through all 5 stations and simulate broken slabs on the polisher to watch SQL views automatically redistribute lost cost onto surviving intact m²."}
                </p>
              </div>
              <ProductionLineShowcase />
            </Reveal>
          </section>

          {/* 3B. INDUSTRIAL PHOTO GALLERY (10 HIGH-RES PHOTOS) */}
          <section
            id="factory-gallery"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr
                    ? "معرض المصنع الحقيقي (6 صور حقيقية من Maadi Marble + صور توضيحية)"
                    : "INSIDE THE STONE FACTORY (6 REAL MAADI MARBLE PHOTOS + ILLUSTRATIVE)"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "مصمم لبيئة مصانع الرخام والماكينات الماسية الحقيقية."
                    : "Engineered for Real Diamond Machines & Modern Stone Plants."}
                </h2>
                <p className="text-sm sm:text-base text-on-surface leading-relaxed">
                  {isAr
                    ? "انقر على أي صورة للتكبير والتنقل بين محطات المصنع الخمس: ساحة البلوكات، المالتي واير، درافيل الـ 736 مجرى، الإيبوكسي، الجلاية، الفريزة، وتابلت الـ QR."
                    : "Click any photo to open the full-screen lightbox across all 5 stations: Block Yard, Multi-Wire Saw, 736-Groove Drums, Epoxy Oven, Polisher, CNC Bridge Saw, and Offline QR Terminal."}
                </p>
              </div>
              <FactoryGallery />
            </Reveal>
          </section>

          {/* 4. THE 5 MAJOR BREAKTHROUGHS (SWIPEABLE CAROUSEL) */}
          <section
            id="breakthroughs"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr
                    ? "02 · أكبر 4 تطورات عملية في StonePlant OS"
                    : "02 · 4 PRACTICAL BREAKTHROUGHS FOR MODERN STONE PLANTS"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "كيف ينقلك النظام من متابعة ماكينة واحدة إلى إدارة مصنع متكامل."
                    : "How StonePlant OS Elevates Your Entire Factory Operation."}
                </h2>
                <p className="text-sm sm:text-base text-on-surface leading-relaxed">
                  {isAr
                    ? "تصفح أو اسحب بين التطورات الأربعة الجوهرية: خط الـ 5 محطات، التكلفة التراكمية والهالك، مرونة الطاولة واللوح QR، وتابلت أرض المصنع أوفلاين."
                    : "Swipe or select through all 4 core breakthroughs: 5-station line, cumulative breakage-adjusted costing, dual-mode bundle/QR slabs, and offline camera floor terminal."}
                </p>
              </div>
              <BreakthroughsCarousel />
            </Reveal>
          </section>

          {/* 5. INTERACTIVE FACTORY ROI & REVENUE CALCULATOR */}
          <section
            id="roi-calculator"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr
                    ? "03 · محاكي العائد المالي (نموذج تقديري وتوضيحي)"
                    : "03 · INTERACTIVE ROI SIMULATOR (MODELED & ILLUSTRATIVE)"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "قدّر الأثر المالي المحتمل عبر محطات مصنعك."
                    : "Model Illustrative Revenue & Margin Impact for Your Plant."}
                </h2>
                <p className="text-sm sm:text-base text-on-surface leading-relaxed">
                  {isAr
                    ? "حرّك المؤشرات وفق عدد ماكيناتك وإنتاجك الشهري لمحاكاة الأثر التقديري لخفض هدر السلك واستعادة التوقفات وضبط التسعير."
                    : "Adjust your machine count, monthly m² output, wire cost, and selling price to simulate modeled, illustrative annual profit impact."}
                </p>
              </div>
              <RoiCalculator primaryHref={primaryHref} />

              {/* Estimated Financial Impact Table + Mandatory Disclaimer */}
              <div className="mt-8 rounded-2xl border border-outline/40 bg-surface-container overflow-hidden shadow-lg">
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-outline/35 bg-surface-container-low text-xs font-mono font-bold uppercase text-primary">
                        <th className="py-3.5 px-5 text-start">
                          {isAr ? "بند التوفير / المكسب" : "Savings / Value Lever"}
                        </th>
                        <th className="py-3.5 px-5 text-start">
                          {isAr ? "الأثر المستهدف بالنظام" : "Target System Impact"}
                        </th>
                        <th className="py-3.5 px-5 text-end">
                          {isAr ? "التوفير التقديري (لماكينة واحدة)" : "Estimated Impact (1 Saw)"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline/25 text-sm">
                      {ESTIMATED_SAVINGS_ROWS.map((row) => (
                        <tr
                          key={row.item.en}
                          className={
                            row.isTotal
                              ? "bg-tertiary/10 font-bold text-primary"
                              : "hover:bg-surface-container-high/50"
                          }
                        >
                          <td className="py-3.5 px-5 font-semibold text-primary">
                            {pickText(row.item, locale)}
                          </td>
                          <td className="py-3.5 px-5 text-on-surface">
                            {pickText(row.impact, locale)}
                          </td>
                          <td className="py-3.5 px-5 text-end font-mono font-extrabold text-tertiary" dir="ltr">
                            {pickText(row.estimate, locale)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="px-5 py-3.5 border-t border-outline/30 bg-surface-container-low text-xs text-on-surface-variant leading-relaxed">
                  {isAr
                    ? "تنبيه: الأرقام التالية تمثل سيناريوهات تقديرية لمصنع رخام متوسط بماكينة سلك متعدد واحدة (إنتاج 6,000 إلى 10,000 م²/شهرياً) وليست نتائج قبل/بعد مضمونة؛ يتم حساب العائد الفعلي لمصنعك مجاناً عند تحليل ملف الـ CSVlog.CSV الخاص بك."
                    : "Note: The figures above represent illustrative scenarios for a mid-sized marble plant with one multi-wire saw (6,000–10,000 m²/month) and are not guaranteed before/after results; your plant's actual numbers are calculated free from your CSVlog.CSV file."}
                </div>
              </div>
            </Reveal>
          </section>

          {/* 5B. PRICING & PACKAGES SECTION */}
          <section
            id="pricing"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr ? "الباقات والأسعار (PRICING)" : "TRANSPARENT PACKAGES & PRICING"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "ابدأ بفحص مجاني لملفات ماكينتك — واشترك لما تشوف الأرقام بعينك."
                    : "Start With a Free Log Audit — Subscribe Once You See Your Own Numbers."}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl">
                {PRICING_TIERS.map((tier) => (
                  <div
                    key={tier.id}
                    className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-all ${
                      tier.highlighted
                        ? "border-tertiary bg-surface-container shadow-xl ring-1 ring-tertiary/40"
                        : "border-outline/40 bg-surface-container shadow-sm"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-extrabold text-primary">
                          {pickText(tier.name, locale)}
                        </h3>
                        {tier.badge && (
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-tertiary text-on-tertiary">
                            {pickText(tier.badge, locale)}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="font-mono text-2xl font-extrabold text-tertiary" dir="ltr">
                          {pickText(tier.monthly, locale)}
                        </p>
                        <p className="font-mono text-xs text-on-surface-variant">
                          {pickText(tier.annual, locale)} · {pickText(tier.setup, locale)}
                        </p>
                      </div>
                      <p className="text-sm text-on-surface leading-relaxed pt-2 border-t border-outline/25">
                        {pickText(tier.summary, locale)}
                      </p>
                    </div>
                    <Link
                      href={primaryHref}
                      className={`inline-flex items-center justify-center h-10 px-4 rounded-xl text-sm font-bold transition-all ${
                        tier.highlighted
                          ? "bg-tertiary text-on-tertiary hover:brightness-105"
                          : "border border-outline/50 bg-surface text-primary hover:border-tertiary"
                      }`}
                    >
                      {isAr ? "ابدأ الآن" : "Get Started"}
                    </Link>
                  </div>
                ))}
              </div>

              {/* Founder Offer Banner */}
              <div className="mt-6 rounded-2xl border border-tertiary/50 bg-tertiary/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <span className="material-symbols-outlined text-[22px] text-tertiary shrink-0">
                    workspace_premium
                  </span>
                  <p className="text-sm font-semibold text-primary leading-relaxed">
                    {isAr
                      ? "عرض خاص لأول 3 مصانع (Founder Offer): خصم 50% على اشتراك السنة الأولى + خصم على رسوم التأسيس مقابل الموافقة على توثيق حالة دراسية وإحالتين."
                      : "Founder Offer (First 3 Plants): 50% off Year-1 subscription + discounted setup fee in exchange for a documented case study and two referrals."}
                  </p>
                </div>
              </div>
            </Reveal>
          </section>

          {/* 6. WHY ONE & ONLY IN THE WORLD (COMPARISON MATRIX) */}
          <section
            id="why-only"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr
                    ? "04 · مصمم خصيصاً لمصانع الأحجار والرخام"
                    : "04 · PURPOSE-BUILT FOR STONE FACTORIES"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "مقارنة StonePlant OS مع أنظمة الـ ERP العامة والإكسل وشاشات الـ PLC."
                    : "How StonePlant OS Compares to Generic ERPs, Spreadsheets & PLC Screens."}
                </h2>
              </div>

              <div className="rounded-2xl border border-outline/40 bg-surface-container overflow-x-auto shadow-lg">
                <table className="w-full text-start border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-outline/35 bg-surface-container-low text-xs font-mono font-bold uppercase">
                      <th className="py-4 px-5 text-start text-primary">
                        {isAr ? "القدرة الهندسية والتجارية" : "Engineering & Commercial Capability"}
                      </th>
                      <th className="py-4 px-3 text-center text-on-surface">
                        {isAr ? "إكسل وورق" : "Spreadsheets"}
                      </th>
                      <th className="py-4 px-3 text-center text-on-surface">
                        {isAr ? "ERP عام" : "Generic ERP"}
                      </th>
                      <th className="py-4 px-3 text-center text-on-surface">
                        {isAr ? "شاشة PLC" : "PLC Screen"}
                      </th>
                      <th className="py-4 px-4 text-center text-primary bg-tertiary/15 border-s border-tertiary/40">
                        StonePlant OS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline/25 text-sm">
                    {COMPARISON_FEATURES.map((row) => (
                      <tr key={row.feature.en} className="hover:bg-surface-container-high/50">
                        <td className="py-3.5 px-5 font-semibold text-primary">
                          {pickText(row.feature, locale)}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <StatusCell state={row.spreadsheets} isAr={isAr} />
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <StatusCell state={row.genericErp} isAr={isAr} />
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <StatusCell state={row.plcOnly} isAr={isAr} />
                        </td>
                        <td className="py-3.5 px-4 text-center bg-tertiary/10 border-s border-tertiary/35">
                          <StatusCell state={row.wirecutOs} isAr={isAr} highlight />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Reveal>
          </section>

          {/* 6B. BLOCK JOURNEY (CLOSED-LOOP WORKFLOW) */}
          <section
            id="block-journey"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr
                    ? "رحلة البلوك جوه StonePlant OS (كيف يعمل النظام؟)"
                    : "HOW STONEPLANT OS WORKS · CLOSED-LOOP WORKFLOW"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "دورة تشغيل مغلقة من ساعة دخول البلوك للساحة لحد تسليم الطلبية."
                    : "A Closed-Loop Workflow From Block Yard Intake to Order Delivery."}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                {BLOCK_JOURNEY_STEPS.map((step) => (
                  <div
                    key={step.number}
                    className="rounded-2xl border border-outline/40 bg-surface-container p-5 space-y-3 hover:border-tertiary/60 transition-colors flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-tertiary/15 text-tertiary border border-tertiary/40">
                          {step.number}
                        </span>
                        <span className="material-symbols-outlined text-[24px] text-tertiary">
                          {step.icon}
                        </span>
                      </div>
                      <h3 className="font-display text-sm sm:text-base font-bold text-primary leading-snug">
                        {pickText(step.title, locale)}
                      </h3>
                      <p className="text-xs sm:text-sm text-on-surface leading-relaxed">
                        {pickText(step.description, locale)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </section>

          {/* 6C. DETAILED CAPABILITIES (8 INTEGRATED MODULES) */}
          <section
            id="capabilities"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr
                    ? "المزايا التفصيلية (8 وحدات متكاملة تغطي المصنع كله)"
                    : "DETAILED CAPABILITIES · 8 INTEGRATED PLANT MODULES"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "كل ما يحتاجه مصنع الرخام في 8 وحدات مترابطة."
                    : "Everything a Marble Plant Needs in 8 Connected Modules."}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {DETAILED_CAPABILITY_MODULES.map((mod) => (
                  <MagicCard
                    key={mod.number}
                    className="bg-surface-container hover:border-tertiary/50 transition-colors"
                  >
                    <div className="p-6 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-tertiary/15 border border-tertiary/40 text-tertiary shrink-0">
                            <span className="material-symbols-outlined text-[22px]">
                              {mod.icon}
                            </span>
                          </span>
                          <h3 className="font-display text-base sm:text-lg font-extrabold text-primary leading-snug">
                            {pickText(mod.title, locale)}
                          </h3>
                        </div>
                        <span className="font-mono text-xs font-bold text-tertiary shrink-0">
                          {mod.number}
                        </span>
                      </div>
                      <ul className="space-y-2.5 text-sm text-on-surface leading-relaxed">
                        {mod.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="material-symbols-outlined text-[16px] text-tertiary shrink-0 mt-0.5">
                              check_circle
                            </span>
                            <span>{pickText(b, locale)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </MagicCard>
                ))}
              </div>
            </Reveal>
          </section>

          {/* 7. BUILT FOR MANUFACTURERS & ENGINEERS */}
          <section
            id="audience"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
                <div className="max-w-2xl space-y-3">
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                    {isAr ? "05 · مصمم لقطبي الصناعة" : "05 · PURPOSE-BUILT FOR TWO WORLDS"}
                  </p>
                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                    {isAr
                      ? "منصة واحدة تجمع أصحاب المصانع والمهندسين."
                      : "One Platform Built for Both Manufacturers & Engineers."}
                  </h2>
                  <p className="text-sm sm:text-base text-on-surface leading-relaxed">
                    {isAr
                      ? "تمكّن الإدارة العليا من ضبط التكلفة التراكمية وهوامش الربح، وتمنح المهندسين دقة الـ PLC وتابلت أرض المصنع وبحوث العمليات."
                      : "Gives factory owners real-time cumulative unit economics and margin protection—while arming engineers with PLC telemetry, offline QR floor terminals, and Operations Research."}
                  </p>
                </div>

                <div className="inline-flex items-center self-start lg:self-auto rounded-xl border border-outline/40 bg-surface-container p-1">
                  {(
                    [
                      { id: "all", en: "Both Views", ar: "عرض الكل" },
                      { id: "manufacturers", en: "Manufacturers", ar: "للمصانع والإدارة" },
                      { id: "engineers", en: "Engineers", ar: "للمهندسين" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAudienceFilter(tab.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        audienceFilter === tab.id
                          ? "bg-primary text-on-primary"
                          : "text-on-surface hover:text-primary"
                      }`}
                    >
                      {isAr ? tab.ar : tab.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-8">
                {visiblePersonas.map((persona) => (
                  <div
                    key={persona.id}
                    className="rounded-2xl border border-outline/40 bg-surface-container overflow-hidden shadow-lg"
                  >
                    <div className="p-6 sm:p-8 border-b border-outline/30 bg-surface-container-low space-y-2">
                      <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-wider px-3.5 py-1 rounded-full border border-tertiary/60 bg-tertiary/15 text-tertiary">
                        {pickText(persona.badge, locale)}
                      </span>
                      <h3 className="font-display text-xl sm:text-2xl font-extrabold text-primary">
                        {pickText(persona.title, locale)}
                      </h3>
                      <p className="text-sm font-semibold text-tertiary">
                        {pickText(persona.subtitle, locale)}
                      </p>
                      <p className="text-sm sm:text-base font-medium text-on-surface leading-relaxed pt-1 max-w-3xl">
                        {pickText(persona.summary, locale)}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-outline/30">
                      {persona.highlights.map((item) => (
                        <MagicCard
                          key={item.title.en}
                          className="bg-surface-container hover:bg-surface-container-high transition-colors"
                        >
                          <div className="p-6 flex flex-col justify-between gap-4">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="material-symbols-outlined text-[28px] text-tertiary">
                                  {item.icon}
                                </span>
                                <span className="text-xs sm:text-sm font-bold text-tertiary">
                                  {pickText(item.metric, locale)}
                                </span>
                              </div>
                              <h4 className="font-display text-base font-bold text-primary">
                                {pickText(item.title, locale)}
                              </h4>
                              <p className="text-sm font-medium text-on-surface leading-relaxed">
                                {pickText(item.description, locale)}
                              </p>
                            </div>
                          </div>
                        </MagicCard>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </section>

          {/* 8. COMPLETE MODULES EXPLORER + AUDITED SQL FORMULAS */}
          <section
            id="modules"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-8">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr ? "06 · نطاق الوحدات والمعادلات المعتمدة" : "06 · COMPLETE SUITE & AUDITED SQL MATH"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "أكثر من 24 وحدة متخصصة فوق معادلات SQL محكمة."
                    : "24+ Purpose-Built Modules Backed by Audited PostgreSQL Formulas."}
                </h2>
              </div>

              <Tabs
                value={activeModuleGroupId}
                onValueChange={setActiveModuleGroupId}
                className="mb-10"
              >
                <TabsList className="flex flex-wrap h-auto gap-2 bg-transparent p-0 mb-6 justify-start">
                  {MODULE_GROUPS.map((group) => (
                    <TabsTrigger
                      key={group.id}
                      value={group.id}
                      className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-outline/40 bg-surface-container text-primary data-[state=active]:bg-primary data-[state=active]:text-on-primary data-[state=active]:border-primary data-[state=active]:shadow-md hover:border-primary transition-all cursor-pointer"
                    >
                      {pickText(group.label, locale)}
                    </TabsTrigger>
                  ))}
                </TabsList>

                {MODULE_GROUPS.map((group) => (
                  <TabsContent
                    key={group.id}
                    value={group.id}
                    className="animate-panel-enter mt-0 rounded-2xl border border-outline/40 bg-surface-container overflow-hidden shadow-lg"
                  >
                    <div className="p-6 sm:p-7 border-b border-outline/30 bg-surface-container-low flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5 max-w-2xl">
                        <h3 className="font-display text-lg sm:text-xl font-bold text-primary">
                          {pickText(group.headline, locale)}
                        </h3>
                        <p className="text-sm text-on-surface">
                          {pickText(group.description, locale)}
                        </p>
                      </div>
                      <span className="self-start md:self-center text-xs font-bold px-3 py-1 rounded-full border border-tertiary/40 bg-tertiary/15 text-tertiary shrink-0">
                        {pickText(group.audience, locale)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-outline/30">
                      {group.modules.map((mod) => (
                        <div
                          key={mod.route}
                          className="group bg-surface-container p-6 space-y-2.5 hover:bg-surface-container-high transition-all"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <h4 className="font-display text-base font-bold text-primary group-hover:text-tertiary transition-colors">
                              {pickText(mod.name, locale)}
                            </h4>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <code
                                  dir="ltr"
                                  className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded bg-surface border border-outline/40 text-tertiary shrink-0 cursor-help"
                                >
                                  {mod.route}
                                </code>
                              </TooltipTrigger>
                              <TooltipContent>
                                {isAr ? "مسار الوحدة المباشر داخل المنصة" : "Direct module route inside platform"}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                          <p className="text-sm text-on-surface leading-relaxed">
                            {pickText(mod.summary, locale)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </TabsContent>
                ))}
              </Tabs>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {FORMULAS.map((formula) => (
                  <div
                    key={formula.code}
                    className="rounded-2xl border border-outline/40 bg-surface-container p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm sm:text-base font-bold text-primary">
                        {pickText(formula.title, locale)}
                      </span>
                      <span className="font-mono text-xs font-bold text-tertiary" dir="ltr">
                        {formula.code}
                      </span>
                    </div>
                    <div
                      dir="ltr"
                      className="rounded-xl border border-outline/40 bg-surface px-4 py-3 font-mono text-xs sm:text-sm font-semibold text-primary overflow-x-auto"
                    >
                      {formula.expression}
                    </div>
                    <p className="text-xs sm:text-sm text-on-surface leading-relaxed">
                      {pickText(formula.explanation, locale)}
                    </p>
                    <p className="font-mono text-xs font-semibold text-tertiary" dir="ltr">
                      SQL: {formula.sqlSource}
                    </p>
                  </div>
                ))}
              </div>
            </Reveal>
          </section>

          {/* 9. SECURITY, RBAC & FAQ */}
          <section
            id="security"
            className="relative border-b border-outline/35 px-5 sm:px-8 lg:px-14 py-16 sm:py-20 scroll-mt-16"
          >
            <CornerCrosshairs />
            <Reveal>
              <div className="max-w-3xl space-y-3 mb-10">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                  {isAr ? "07 · الحوكمة والأمان والصلاحيات (5 أدوار)" : "07 · ENTERPRISE SECURITY & 5-ROLE RBAC"}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                  {isAr
                    ? "صلاحيات دقيقة على مستوى الصف (RLS) وسجل تدقيق شامل."
                    : "Row-Level Security, Immutable Archives & 5-Role Governance."}
                </h2>
              </div>

              <div className="rounded-2xl border border-outline/40 bg-surface-container overflow-x-auto mb-12 shadow-lg">
                <table className="w-full text-start border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-outline/35 bg-surface-container-low text-xs font-mono font-bold uppercase text-primary">
                      <th className="py-3.5 px-5 text-start">{isAr ? "الدور الوظيفي" : "Role"}</th>
                      <th className="py-3.5 px-4 text-center">{isAr ? "المؤشرات" : "KPIs"}</th>
                      <th className="py-3.5 px-4 text-center">{isAr ? "رفع CSV / QR" : "Ingest / QR"}</th>
                      <th className="py-3.5 px-4 text-center">{isAr ? "البيانات" : "Master Data"}</th>
                      <th className="py-3.5 px-4 text-center">{isAr ? "التكاليف" : "Costing"}</th>
                      <th className="py-3.5 px-4 text-center">{isAr ? "الإدارة" : "Admin"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline/25 text-sm">
                    {RBAC_ROLES.map((r) => (
                      <tr key={r.role} className="hover:bg-surface-container-high/50">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2">
                            <code
                              dir="ltr"
                              className="font-mono text-xs px-2 py-0.5 rounded border border-outline/40 bg-surface text-primary font-bold"
                            >
                              {r.role}
                            </code>
                            <span className="font-bold text-primary">
                              {pickText(r.title, locale)}
                            </span>
                          </div>
                          <p className="text-xs text-on-surface mt-1">
                            {pickText(r.scope, locale)}
                          </p>
                        </td>
                        {[r.kpis, r.ingest, r.masterData, r.costing, r.admin].map((allowed, i) => (
                          <td key={i} className="py-3.5 px-4 text-center">
                            <span
                              className={`material-symbols-outlined text-[19px] ${
                                allowed ? "text-tertiary" : "text-on-surface/35"
                              }`}
                            >
                              {allowed ? "check_circle" : "remove"}
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* FAQ */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-4 space-y-3">
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-tertiary">
                    {isAr ? "08 · أسئلة شائعة" : "08 · FREQUENTLY ASKED"}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-primary">
                    {isAr
                      ? "جاهز لأي مصنع أحجار من اليوم الأول."
                      : "Built for Any Stone Plant From Day One."}
                  </h3>
                </div>

                <div className="lg:col-span-8 rounded-2xl border border-outline/40 bg-surface-container divide-y divide-outline/30">
                  {FAQ_ITEMS.map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div key={item.question.en}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-start hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                        >
                          <span className="font-display text-sm sm:text-base font-bold text-primary">
                            {pickText(item.question, locale)}
                          </span>
                          <span className="material-symbols-outlined text-[20px] text-primary shrink-0">
                            {isOpen ? "remove" : "add"}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="px-6 pb-5 text-sm text-on-surface leading-relaxed animate-panel-enter">
                            {pickText(item.answer, locale)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </Reveal>
          </section>

          {/* 10. FINAL HIGH-CONVERSION CTA BANNER */}
          <section className="relative px-5 sm:px-8 lg:px-14 py-16 sm:py-24 overflow-hidden">
            <CornerCrosshairs />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,color-mix(in_srgb,var(--tertiary)_14%,transparent),transparent_70%)]"
            />
            <div className="relative z-10 max-w-3xl mx-auto text-center space-y-6">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider px-3.5 py-1 rounded-full border border-tertiary/50 bg-tertiary/15 text-tertiary">
                {isAr ? "STONEPLANT OS · 5 محطات · تكلفة تراكمية" : "STONEPLANT OS · 5 STATIONS · CUMULATIVE COSTING"}
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-primary">
                {isAr
                  ? "بلوك واحد أو بكرة سلك واحدة لو اتنقذوا، غطّوا تمن النظام أضعاف."
                  : "Save One Marble Block or Diamond Wire Spool — and the System Pays for Itself Many Times Over."}
              </h2>
              <p className="text-sm sm:text-base text-on-surface leading-relaxed">
                {isAr
                  ? "ابعت ملف CSVlog.CSV لأسبوع واحد، أو اطلب زيارة ميدانية بديمو لايف على بيانات حقيقية داخل مصنعك."
                  : "Send one week of CSVlog.CSV files for a free 48-hour audit, or request a live on-site demo using real factory data."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl bg-tertiary text-on-tertiary text-sm sm:text-base font-extrabold hover:brightness-105 transition-all shadow-md"
                >
                  <span>
                    {isAr ? "ابعت ملف الـ Log للفحص المجاني" : "Send Log File for Free Audit"}
                  </span>
                  <span className="material-symbols-outlined text-[18px]">
                    {isAr ? "arrow_back" : "arrow_forward"}
                  </span>
                </Link>
                <a
                  href="#pricing"
                  className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl border-2 border-outline/50 bg-surface-container text-primary text-sm font-bold hover:border-primary transition-colors"
                >
                  <span>{isAr ? "تواصل واتساب / احجز ديمو" : "WhatsApp / Book Live Demo"}</span>
                </a>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-outline/35 bg-surface-container-low">
        <div className="w-full px-5 sm:px-8 lg:px-12 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-medium text-on-surface">
          <div className="flex items-center gap-3">
            <MaadiLogo
              size="xs"
              logoUrl="/stoneplant-logo.png"
              altText={branding.companyName || "StonePlant OS"}
              titleText={branding.platformTitle || "StonePlant OS"}
            />
            <span>
              StonePlant OS ·{" "}
              {branding.companyName && !branding.companyName.toLowerCase().includes("maadi")
                ? branding.companyName
                : "NEXALYTIX"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#production-line" className="hover:text-tertiary transition-colors">
              {isAr ? "خط الإنتاج" : "5-Station Line"}
            </a>
            <a href="#breakthroughs" className="hover:text-tertiary transition-colors">
              {isAr ? "التطورات" : "Breakthroughs"}
            </a>
            <a href="#roi-calculator" className="hover:text-tertiary transition-colors">
              {isAr ? "حاسبة العائد" : "ROI Calculator"}
            </a>
            <Link href={primaryHref} className="text-primary font-bold hover:underline">
              {primaryLabel}
            </Link>
          </div>
        </div>
      </footer>
    </div>
    </TooltipProvider>
  );
}
