"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { UserRole } from "@/lib/auth";
import { useLocale } from "@/app/components/LocaleProvider";
import { usePlatformConfig } from "@/app/components/PlatformConfigProvider";
import { isModuleEnabled } from "@/lib/platform-config";
import type { TranslationKey } from "@/lib/i18n";

interface CommandItem {
  id: string;
  labelKey: TranslationKey;
  sectionKey: TranslationKey;
  href: string;
  icon: string;
  keywords: string;
  roles?: UserRole[];
}

const COMMAND_ITEMS: CommandItem[] = [
  { id: "dash", labelKey: "nav.title.dashboard", sectionKey: "nav.section.production", href: "/dashboard", icon: "dashboard", keywords: "home overview kpi summary لوحة الانتاج مؤشرات الرئيسية" },
  { id: "ops", labelKey: "nav.title.operations", sectionKey: "nav.section.production", href: "/dashboard/operations", icon: "precision_manufacturing", keywords: "cuts slabs blocks jobs عمليات نشر الواح كتل" },
  { id: "live", labelKey: "nav.title.liveJobs", sectionKey: "nav.section.production", href: "/dashboard/live-jobs", icon: "timelapse", keywords: "realtime active running saw وظائف حية تشغيل مباشر" },
  { id: "wires", labelKey: "nav.title.wires", sectionKey: "nav.section.production", href: "/dashboard/wires", icon: "line_weight", keywords: "beads consumption life predictor اسلاك خرز ماسي استهلاك تآكل" },
  { id: "grooves", labelKey: "nav.title.grooves", sectionKey: "nav.section.production", href: "/dashboard/grooves", icon: "donut_large", keywords: "roller drum polyurethane regroove recoat pitch أخاديد رولر أسطوانات بولي يوريثان تخديد" },
  { id: "stones", labelKey: "nav.title.stones", sectionKey: "nav.section.production", href: "/dashboard/stones", icon: "view_in_ar", keywords: "marble granite hardness speed احجار رخام جرانيت صلابة كتل" },
  { id: "operators", labelKey: "nav.title.operators", sectionKey: "nav.section.production", href: "/dashboard/operators", icon: "badge", keywords: "staff shifts crew مشغلين فنيين ورديات" },
  { id: "oplog", labelKey: "nav.title.operatorLog", sectionKey: "nav.section.production", href: "/dashboard/operator-log", icon: "assignment_ind", keywords: "handover notes shift سجل الورديات تسليم ملاحظات" },
  { id: "groove-sheet", labelKey: "nav.title.grooveSheet", sectionKey: "nav.section.production", href: "/dashboard/groove-sheet", icon: "grid_on", keywords: "groove sheet paper log check blue worn slabs block ورقة سجل الجروف صح أزرق طاولات بلوك" },
  { id: "floor-terminal", labelKey: "nav.item.floorTerminal", sectionKey: "nav.section.production", href: "/dashboard/floor-terminal", icon: "tablet_mac", keywords: "floor terminal tablet resin polishing cut to size qr stage run محطة ارضية المصنع ريزن تلميع تفصيل باركود", roles: ["admin", "supervisor", "operator"] },
  { id: "ai-agent", labelKey: "nav.title.aiAgent", sectionKey: "nav.section.analytics", href: "/dashboard/ai-agent", icon: "smart_toy", keywords: "ai agent chat assistant memory supabase analyze manager ذكاء اصطناعي مساعد محادثة ذاكرة تحليل", roles: ["admin", "supervisor", "accountant"] },
  { id: "reports", labelKey: "nav.title.reports", sectionKey: "nav.section.analytics", href: "/dashboard/reports", icon: "print", keywords: "reports print pdf bilingual daily management summary تقارير طباعة" },
  { id: "scorecard", labelKey: "nav.title.kpiScorecard", sectionKey: "nav.section.analytics", href: "/dashboard/kpi-scorecard", icon: "analytics", keywords: "oee mtbf mttr cpk spc otd kerf trends sparkline بطاقة الاداء مؤشرات" },
  { id: "intelligence", labelKey: "nav.title.intelligence", sectionKey: "nav.section.analytics", href: "/dashboard/intelligence", icon: "insights", keywords: "six big losses waterfall digital twin what-if quarry p&l copq yard aging frontier operator fair score eta wire break risk esg co2 ذكاء المصنع شلال الخسائر محاكي ربحية المحاجر كربون" },
  { id: "benchmarking", labelKey: "nav.title.benchmarking", sectionKey: "nav.section.analytics", href: "/dashboard/benchmarking", icon: "leaderboard", keywords: "benchmark machine operator shift recipe forecast wire runway مقارنات تنبؤات وصفات" },
  { id: "wallboard", labelKey: "nav.title.wallboard", sectionKey: "nav.section.analytics", href: "/dashboard/wallboard", icon: "tv", keywords: "tv wallboard executive display fullscreen شاشة تنفيذية عرض" },
  { id: "health", labelKey: "nav.title.machineHealth", sectionKey: "nav.section.analytics", href: "/dashboard/machine-health", icon: "monitoring", keywords: "current vibration motor wear صحة الماكينة صيانة تنبؤية محرك" },
  { id: "energy", labelKey: "nav.title.energy", sectionKey: "nav.section.analytics", href: "/dashboard/energy", icon: "bolt", keywords: "kwh electricity power factor طاقة كهرباء استهلاك" },
  { id: "downtime", labelKey: "nav.title.downtime", sectionKey: "nav.section.analytics", href: "/dashboard/downtime", icon: "warning", keywords: "stops idle gaps failures اعطال توقفات فواصل" },
  { id: "lean", labelKey: "nav.title.lean", sectionKey: "nav.section.optimization", href: "/dashboard/lean", icon: "factory", keywords: "lean andon smed kanban kaizen 5s 5-whys pdca vsm takt wip تصنيع رشيق اندون تبديل كانبان كايزن قيمة" },
  { id: "or", labelKey: "nav.title.optimization", sectionKey: "nav.section.optimization", href: "/dashboard/optimization", icon: "hub", keywords: "operations research yield knapsack gantt quote eoq forecast monte carlo بحوث العمليات تحسين جدولة" },
  { id: "yard", labelKey: "nav.title.blockYard", sectionKey: "nav.section.erp", href: "/dashboard/block-yard", icon: "warehouse", keywords: "quarry raw blocks bundles finished goods ساحة الكتل مخزون الالواح" },
  { id: "slabs", labelKey: "nav.item.slabs", sectionKey: "nav.section.erp", href: "/dashboard/slabs", icon: "qr_code_2", keywords: "slabs qr registry serialized labels trace ألواح سجل باركود ملصقات تتبع" },
  { id: "inv", labelKey: "nav.title.inventory", sectionKey: "nav.section.erp", href: "/dashboard/inventory", icon: "inventory_2", keywords: "stock warehouse locations movements مخزون مستودع قطع غيار" },
  { id: "maint", labelKey: "nav.title.maintenance", sectionKey: "nav.section.erp", href: "/dashboard/maintenance", icon: "build", keywords: "pm tasks overdue work orders صيانة وقائية اوامر عمل" },
  { id: "cost", labelKey: "nav.title.costing", sectionKey: "nav.section.erp", href: "/dashboard/costing", icon: "request_quote", keywords: "margin profit usd egp cost per m2 تكاليف هامش ربح", roles: ["admin", "accountant", "supervisor"] },
  { id: "orders", labelKey: "nav.title.orders", sectionKey: "nav.section.erp", href: "/dashboard/orders", icon: "receipt_long", keywords: "sales dispatch qc print طلبات عملاء شحن طباعة", roles: ["admin", "accountant", "supervisor"] },
  { id: "upload", labelKey: "nav.title.upload", sectionKey: "nav.section.data", href: "/dashboard/upload", icon: "upload_file", keywords: "import ingest file رفع ملف استيراد سجل", roles: ["admin", "supervisor", "operator"] },
  { id: "imports", labelKey: "nav.title.importHistory", sectionKey: "nav.section.data", href: "/dashboard/import-history", icon: "history", keywords: "batches uploads سجل الاستيراد دفعات" },
  { id: "dq", labelKey: "nav.title.dataQuality", sectionKey: "nav.section.data", href: "/dashboard/data-quality", icon: "rule", keywords: "checks alerts validation جودة البيانات فحص شذوذ" },
  { id: "users", labelKey: "nav.title.users", sectionKey: "nav.section.admin", href: "/dashboard/users", icon: "manage_accounts", keywords: "permissions access مستخدمين صلاحيات ادوار", roles: ["admin", "supervisor"] },
  { id: "audit", labelKey: "nav.title.auditLog", sectionKey: "nav.section.admin", href: "/dashboard/audit-log", icon: "policy", keywords: "diff history changes سجل المراجعة الامان التغييرات", roles: ["admin", "supervisor"] },
  { id: "settings", labelKey: "nav.title.settings", sectionKey: "nav.section.admin", href: "/dashboard/settings", icon: "settings", keywords: "branding theme currency shifts machines اعدادات المصنع العملة اللغة", roles: ["admin", "supervisor"] },
];

export default function CommandPalette({
  open,
  onClose,
  userRole = "viewer",
}: {
  open: boolean;
  onClose: () => void;
  userRole?: UserRole;
}) {
  const router = useRouter();
  const { config } = usePlatformConfig();
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const visibleItems = useMemo(() => {
    const allowed = COMMAND_ITEMS.filter(
      (item) =>
        (!item.roles || item.roles.includes(userRole)) &&
        isModuleEnabled(item.href, config.feature_flags) &&
        (item.href !== "/dashboard/operator-log" ||
          config.feature_flags.enable_operator_shift_logs)
    );
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (item) =>
        t(item.labelKey).toLowerCase().includes(q) ||
        t(item.sectionKey).toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [query, userRole, config.feature_flags, t]);

  useEffect(() => {
    if (open) {
      queueMicrotask(() => {
        setQuery("");
        setActiveIndex(0);
        inputRef.current?.focus();
      });
    }
  }, [open]);

  if (!open) return null;

  const safeIndex = Math.min(activeIndex, Math.max(0, visibleItems.length - 1));

  const handleSelect = (href: string) => {
    onClose();
    router.push(href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, visibleItems.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev - 1 < 0 ? Math.max(0, visibleItems.length - 1) : prev - 1
      );
    } else if (e.key === "Enter" && visibleItems[safeIndex]) {
      e.preventDefault();
      handleSelect(visibleItems[safeIndex].href);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("nav.palette.aria")}
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-surface-container border border-outline-variant shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-outline-variant bg-surface-container-low">
          <span className="material-symbols-outlined text-secondary text-[20px]" aria-hidden="true">
            search
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={t("nav.palette.placeholder")}
            className="flex-1 bg-transparent text-on-surface text-[15px] placeholder:text-outline focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-[11px] font-mono text-outline" dir="ltr">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-0.5">
          {visibleItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-outline">
              {t("nav.palette.noMatches", { query })}
            </div>
          ) : (
            visibleItems.map((item, idx) => {
              const selected = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item.href)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-start transition-colors cursor-pointer ${
                    selected
                      ? "bg-primary-container/20 text-on-surface border border-secondary/40"
                      : "text-on-surface-variant hover:bg-surface-container-high border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`material-symbols-outlined text-[19px] shrink-0 ${
                        selected ? "text-secondary" : "text-outline"
                      }`}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="text-[14px] font-medium truncate">
                      {t(item.labelKey)}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-outline shrink-0">
                    {t(item.sectionKey)}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-outline-variant bg-surface-container-low/80 flex items-center justify-between text-[11px] text-outline">
          <div className="flex items-center gap-3">
            <span>{t("nav.palette.navigate")}</span>
            <span>{t("nav.palette.open")}</span>
          </div>
          <span className="font-mono" dir="ltr">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
