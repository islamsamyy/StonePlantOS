"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlatformConfig } from "@/lib/platform-config";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import MaadiLogo from "@/app/components/MaadiLogo";
import {
  updateAppearanceAction,
  updateCompanyBrandingAction,
} from "../actions";
import {
  ActionStatusBanner,
  AdminOnlyNotice,
  INPUT_CLS,
  LABEL_CLS,
  SaveButton,
  SettingsSectionCard,
  useSettingsAction,
} from "../components/SettingsFormFeedback";

export function CompanyIdentityTab({
  config,
  isAdmin,
}: {
  config: PlatformConfig;
  isAdmin: boolean;
}) {
  const { state, formAction, isPending } = useSettingsAction(
    updateCompanyBrandingAction
  );
  const { l } = useLocale();
  const { pushToast } = useToast();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [logoUrl, setLogoUrl] = useState(config.logo_url);
  const [titlePreview, setTitlePreview] = useState(config.platform_title);
  const [subtitlePreview, setSubtitlePreview] = useState(config.platform_subtitle);
  const [plantPreview, setPlantPreview] = useState(config.plant_name);
  const [uploading, setUploading] = useState(false);

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file || !isAdmin) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/settings/logo", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pushToast(data.message ?? l("Logo upload failed.", "فشل رفع الشعار."), "error");
      } else {
        setLogoUrl(data.url);
        pushToast(data.message ?? l("Brand logo updated.", "تم تحديث شعار العلامة التجارية."), "success");
        router.refresh();
      }
    } catch {
      pushToast(l("Network error while uploading logo.", "خطأ في الشبكة أثناء رفع الشعار."), "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-space-md">
      <AdminOnlyNotice visible={!isAdmin} />

      <form action={formAction} className="space-y-space-md">
        <SettingsSectionCard
          icon="apartment"
          title={l("Company, Plant & Platform Identity", "هوية الشركة والمصنع والمنصة")}
          subtitle={l(
            "Controls the brand name, plant badge, browser tab titles, printable headers, and company logo across the entire ERP.",
            "يتحكم في اسم العلامة التجارية وشارة المصنع وعناوين التبويب وترويسات الطباعة وشعار الشركة عبر نظام ERP بالكامل."
          )}
          rightSlot={
            isAdmin && <SaveButton pending={isPending} label={l("Save Identity", "حفظ الهوية")} />
          }
        >
          <ActionStatusBanner state={state} />

          {/* Live Sidebar Header Preview + Logo Upload */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/60">
            <div className="lg:col-span-5 flex flex-col justify-between gap-3">
              <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
                {l("Live Sidebar & Header Preview", "معاينة حية للشريط الجانبي والترويسة")}
              </span>
              <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/60 space-y-2">
                <div className="flex items-center gap-3">
                  <MaadiLogo
                    size="sm"
                    logoUrl={logoUrl}
                    altText={config.company_name}
                  />
                  <div className="min-w-0">
                    <div className="font-headline-sm text-[15px] font-semibold text-primary truncate leading-none">
                      {titlePreview || "WireCut OS"}
                    </div>
                    <div className="text-[11px] text-outline truncate mt-0.5">
                      {subtitlePreview || l("Multi-Wire Saw ERP", "نظام ERP لمناشير السلك المتعدد")}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-outline-variant/40 flex items-center gap-1.5 text-[10px] uppercase font-mono text-on-surface-variant">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                  <span>{plantPreview || l("Plant", "المصنع")}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-3">
              <div>
                <label className={LABEL_CLS}>
                  {l("Brand Logo Upload (PNG / SVG / WebP, max 2 MB)", "رفع شعار الشركة (PNG / SVG / WebP، بحد أقصى 2 MB)")}
                </label>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    disabled={!isAdmin || uploading}
                    onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={!isAdmin || uploading}
                    onClick={() => fileRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-surface-container border border-outline-variant hover:border-secondary text-xs font-medium text-on-surface inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {uploading ? "progress_activity" : "upload"}
                    </span>
                    {uploading
                      ? l("Uploading...", "جارٍ الرفع...")
                      : l("Upload Logo to Supabase Storage", "رفع الشعار إلى تخزين Supabase")}
                  </button>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setLogoUrl("/stoneplant-logo.png")}
                    className="px-2.5 py-2 rounded-lg border border-outline-variant/60 text-xs text-outline hover:text-on-surface disabled:opacity-50 cursor-pointer"
                  >
                    {l("Use Default Logo", "استخدام الشعار الافتراضي")}
                  </button>
                </div>
              </div>
              <div>
                <label className={LABEL_CLS}>
                  {l("Logo URL (Auto-filled on upload or custom URL)", "رابط الشعار (يُعبّأ تلقائياً عند الرفع أو رابط مخصص)")}
                </label>
                <input
                  type="text"
                  name="logo_url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  disabled={!isAdmin}
                  dir="ltr"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>{l("Company Legal Name", "الاسم القانوني للشركة")}</label>
              <input
                type="text"
                name="company_name"
                required
                defaultValue={config.company_name}
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Plant / Factory Site Name", "اسم المصنع / الموقع")}</label>
              <input
                type="text"
                name="plant_name"
                required
                value={plantPreview}
                onChange={(e) => setPlantPreview(e.target.value)}
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Platform Title", "عنوان المنصة")}</label>
              <input
                type="text"
                name="platform_title"
                required
                value={titlePreview}
                onChange={(e) => setTitlePreview(e.target.value)}
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Platform Subtitle", "الوصف الفرعي للمنصة")}</label>
              <input
                type="text"
                name="platform_subtitle"
                value={subtitlePreview}
                onChange={(e) => setSubtitlePreview(e.target.value)}
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-outline-variant/30">
            <div>
              <label className={LABEL_CLS}>{l("Contact Email", "البريد الإلكتروني للتواصل")}</label>
              <input
                type="email"
                name="email"
                defaultValue={config.company_meta.email}
                placeholder="ops@maadimarble.com"
                disabled={!isAdmin}
                dir="ltr"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Factory Phone", "هاتف المصنع")}</label>
              <input
                type="text"
                name="phone"
                defaultValue={config.company_meta.phone}
                placeholder="+20 2 ..."
                disabled={!isAdmin}
                dir="ltr"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Website", "الموقع الإلكتروني")}</label>
              <input
                type="text"
                name="website"
                defaultValue={config.company_meta.website}
                placeholder="https://maadimarble.com"
                disabled={!isAdmin}
                dir="ltr"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Tax ID / VAT Registration", "الرقم الضريبي / تسجيل VAT")}</label>
              <input
                type="text"
                name="tax_id"
                defaultValue={config.company_meta.tax_id}
                placeholder={l("e.g. 100-234-567", "مثال: 100-234-567")}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Commercial Reg. No.", "رقم السجل التجاري")}</label>
              <input
                type="text"
                name="commercial_reg_no"
                defaultValue={config.company_meta.commercial_reg_no}
                placeholder={l("e.g. CR-98231", "مثال: CR-98231")}
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{l("Document Footer Note", "ملاحظة تذييل المستندات")}</label>
              <input
                type="text"
                name="footer_note"
                defaultValue={config.company_meta.footer_note}
                placeholder={l("Printed from WireCut OS", "مطبوع من نظام WireCut OS")}
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-3">
              <label className={LABEL_CLS}>{l("Factory Address", "عنوان المصنع")}</label>
              <input
                type="text"
                name="address"
                defaultValue={config.company_meta.address}
                placeholder={l(
                  "Shaq El-Thoban Industrial Zone, Maadi, Cairo, Egypt",
                  "المنطقة الصناعية شق الثعبان، المعادي، القاهرة، مصر"
                )}
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
          </div>
        </SettingsSectionCard>
      </form>
    </div>
  );
}

const COLOR_PRESETS = [
  { nameEn: "Vercel Monochrome (Default)", nameAr: "أحادي اللون (افتراضي)", primary: "", secondary: "", tertiary: "" },
  { nameEn: "Industrial Amber", nameAr: "كهرماني صناعي", primary: "#fef08a", secondary: "#f59e0b", tertiary: "#34d399" },
  { nameEn: "Royal Marble Blue", nameAr: "أزرق رخامي ملكي", primary: "#bfdbfe", secondary: "#3b82f6", tertiary: "#2dd4bf" },
  { nameEn: "Emerald Quarry", nameAr: "زمردي للمحاجر", primary: "#a7f3d0", secondary: "#10b981", tertiary: "#38bdf8" },
];

export function AppearanceTab({
  config,
  isAdmin,
}: {
  config: PlatformConfig;
  isAdmin: boolean;
}) {
  const { state, formAction, isPending } = useSettingsAction(
    updateAppearanceAction
  );
  const { l } = useLocale();

  const [primary, setPrimary] = useState(config.appearance_config.brand_primary ?? "");
  const [secondary, setSecondary] = useState(config.appearance_config.brand_secondary ?? "");
  const [tertiary, setTertiary] = useState(config.appearance_config.brand_tertiary ?? "");

  return (
    <div className="space-y-space-md">
      <AdminOnlyNotice visible={!isAdmin} />
      <form action={formAction} className="space-y-space-md">
        <SettingsSectionCard
          icon="palette"
          title={l("Branding Palette, Theme & Density", "لوحة الألوان والمظهر وكثافة العرض")}
          subtitle={l(
            "Customize global accent colors (applied live via CSS tokens), default dark/light mode, table density, and hero watermark.",
            "خصّص الألوان الرئيسية (تُطبّق فورياً عبر متغيرات CSS) والوضع الداكن/الفاتح الافتراضي وكثافة الجداول والعلامة المائية."
          )}
          rightSlot={
            isAdmin && <SaveButton pending={isPending} label={l("Save Theme", "حفظ المظهر")} />
          }
        >
          <ActionStatusBanner state={state} />

          <div className="flex flex-wrap gap-2">
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.nameEn}
                type="button"
                disabled={!isAdmin}
                onClick={() => {
                  setPrimary(preset.primary);
                  setSecondary(preset.secondary);
                  setTertiary(preset.tertiary);
                }}
                className="px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-secondary text-xs text-on-surface flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/20"
                  style={{ backgroundColor: preset.secondary || "#ededed" }}
                />
                {l(preset.nameEn, preset.nameAr)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>{l("Default Color Mode", "وضع الألوان الافتراضي")}</label>
              <select
                name="default_theme"
                defaultValue={config.appearance_config.default_theme}
                disabled={!isAdmin}
                className={INPUT_CLS}
              >
                <option value="dark">{l("Dark (Industrial Cockpit)", "داكن (لوحة تحكم صناعية)")}</option>
                <option value="light">{l("Light (Office / Print)", "فاتح (مكتبي / للطباعة)")}</option>
                <option value="system">{l("System Preference", "حسب إعدادات النظام")}</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Primary Brand Hex", "اللون الرئيسي (Hex)")}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={primary || "#ffffff"}
                  disabled={!isAdmin}
                  onChange={(e) => setPrimary(e.target.value)}
                  className="w-9 h-9 rounded border border-outline-variant bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  name="brand_primary"
                  value={primary}
                  onChange={(e) => setPrimary(e.target.value)}
                  placeholder={l("Default (#ffffff)", "افتراضي (#ffffff)")}
                  disabled={!isAdmin}
                  dir="ltr"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Secondary Accent Hex", "اللون الثانوي (Hex)")}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={secondary || "#ededed"}
                  disabled={!isAdmin}
                  onChange={(e) => setSecondary(e.target.value)}
                  className="w-9 h-9 rounded border border-outline-variant bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  name="brand_secondary"
                  value={secondary}
                  onChange={(e) => setSecondary(e.target.value)}
                  placeholder={l("Default (#ededed)", "افتراضي (#ededed)")}
                  disabled={!isAdmin}
                  dir="ltr"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>{l("Success / Tertiary Hex", "لون النجاح / الثالثي (Hex)")}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={tertiary || "#46a758"}
                  disabled={!isAdmin}
                  onChange={(e) => setTertiary(e.target.value)}
                  className="w-9 h-9 rounded border border-outline-variant bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  name="brand_tertiary"
                  value={tertiary}
                  onChange={(e) => setTertiary(e.target.value)}
                  placeholder={l("Default (#46a758)", "افتراضي (#46a758)")}
                  disabled={!isAdmin}
                  dir="ltr"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-outline-variant/30">
            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer">
              <input
                type="checkbox"
                name="show_watermark"
                defaultChecked={config.appearance_config.show_watermark}
                disabled={!isAdmin}
                className="mt-0.5 accent-secondary"
              />
              <div>
                <div className="text-xs font-semibold text-on-surface">
                  {l("Show Logo Watermark in Banners", "إظهار العلامة المائية للشعار في اللافتات")}
                </div>
                <div className="text-[11px] text-outline">
                  {l(
                    "Displays subtle company watermark on dashboard hero headers",
                    "يعرض علامة مائية خفيفة للشعار في ترويسات صفحات لوحة التحكم"
                  )}
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer">
              <input
                type="checkbox"
                name="compact_tables"
                defaultChecked={config.appearance_config.compact_tables}
                disabled={!isAdmin}
                className="mt-0.5 accent-secondary"
              />
              <div>
                <div className="text-xs font-semibold text-on-surface">
                  {l("Compact Data Table Density", "كثافة مدمجة لجداول البيانات")}
                </div>
                <div className="text-[11px] text-outline">
                  {l(
                    "Tighter row spacing for high-density ERP ledger screens",
                    "مسافات صفوف أضيق لشاشات سجلات ERP عالية الكثافة"
                  )}
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60 cursor-pointer">
              <input
                type="checkbox"
                name="sidebar_default_collapsed"
                defaultChecked={config.appearance_config.sidebar_default_collapsed}
                disabled={!isAdmin}
                className="mt-0.5 accent-secondary"
              />
              <div>
                <div className="text-xs font-semibold text-on-surface">
                  {l("Start With Collapsed Sidebar", "البدء بشريط جانبي مطوي")}
                </div>
                <div className="text-[11px] text-outline">
                  {l(
                    "Maximizes screen width on factory floor displays (Ctrl+B toggles)",
                    "يزيد عرض الشاشة على شاشات أرضية المصنع (Ctrl+B للتبديل)"
                  )}
                </div>
              </div>
            </label>
          </div>
        </SettingsSectionCard>
      </form>
    </div>
  );
}
