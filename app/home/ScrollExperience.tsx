"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/app/components/LocaleProvider";

export default function ScrollExperience() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [progress, setProgress] = useState(0);
  const [showDock, setShowDock] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      setProgress(pct);
      setShowDock(scrollTop > 420);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      {/* Top Reading / Scroll Progress Bar */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 z-50 h-[3px] bg-transparent pointer-events-none"
      >
        <div
          className="h-full bg-gradient-to-r from-tertiary via-primary to-tertiary transition-[width] duration-150 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Floating UX Quick-Action & Back-to-Top Dock */}
      <div
        className={`fixed bottom-5 end-5 z-40 flex items-center gap-2 transition-all duration-300 ${
          showDock
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 translate-y-4 pointer-events-none"
        }`}
      >
        <a
          href="#roi-calculator"
          className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-tertiary/50 bg-surface-container/95 backdrop-blur-md text-xs font-bold text-primary shadow-lg hover:bg-tertiary hover:text-black transition-all hover:-translate-y-0.5"
        >
          <span className="material-symbols-outlined text-[16px]">calculate</span>
          <span>{isAr ? "حاسبة العائد" : "ROI"}</span>
        </a>
        <button
          type="button"
          onClick={scrollToTop}
          aria-label={isAr ? "العودة للأعلى" : "Back to top"}
          className="inline-flex items-center justify-center h-10 w-10 rounded-full border border-outline/45 bg-surface-container/95 backdrop-blur-md text-primary shadow-lg hover:bg-primary hover:text-on-primary transition-all hover:-translate-y-0.5 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_upward</span>
        </button>
      </div>
    </>
  );
}
