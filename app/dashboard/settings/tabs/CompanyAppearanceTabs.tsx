"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlatformConfig } from "@/lib/platform-config";
import { useToast } from "@/app/components/ToastProvider";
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
        pushToast(data.message ?? "Logo upload failed.", "error");
      } else {
        setLogoUrl(data.url);
        pushToast(data.message ?? "Brand logo updated.", "success");
        router.refresh();
      }
    } catch {
      pushToast("Network error while uploading logo.", "error");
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
          title="Company, Plant & Platform Identity"
          subtitle="Controls the brand name, plant badge, browser tab titles, printable headers, and company logo across the entire ERP."
          rightSlot={
            isAdmin && <SaveButton pending={isPending} label="Save Identity" />
          }
        >
          <ActionStatusBanner state={state} />

          {/* Live Sidebar Header Preview + Logo Upload */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/60">
            <div className="lg:col-span-5 flex flex-col justify-between gap-3">
              <span className="text-[10px] font-mono uppercase tracking-wider text-outline">
                Live Sidebar &amp; Header Preview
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
                      {subtitlePreview || "Multi-Wire Saw ERP"}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-outline-variant/40 flex items-center gap-1.5 text-[10px] uppercase font-mono text-on-surface-variant">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                  <span>{plantPreview || "Plant"}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-3">
              <div>
                <label className={LABEL_CLS}>Brand Logo Upload (PNG / SVG / WebP, max 2 MB)</label>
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
                    {uploading ? "Uploading..." : "Upload Logo to Supabase Storage"}
                  </button>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setLogoUrl("/maadi-logo.png")}
                    className="px-2.5 py-2 rounded-lg border border-outline-variant/60 text-xs text-outline hover:text-on-surface disabled:opacity-50 cursor-pointer"
                  >
                    Use Default Logo
                  </button>
                </div>
              </div>
              <div>
                <label className={LABEL_CLS}>Logo URL (Auto-filled on upload or custom URL)</label>
                <input
                  type="text"
                  name="logo_url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  disabled={!isAdmin}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>Company Legal Name</label>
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
              <label className={LABEL_CLS}>Plant / Factory Site Name</label>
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
              <label className={LABEL_CLS}>Platform Title</label>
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
              <label className={LABEL_CLS}>Platform Subtitle</label>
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
              <label className={LABEL_CLS}>Contact Email</label>
              <input
                type="email"
                name="email"
                defaultValue={config.company_meta.email}
                placeholder="ops@maadimarble.com"
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Factory Phone</label>
              <input
                type="text"
                name="phone"
                defaultValue={config.company_meta.phone}
                placeholder="+20 2 ..."
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Website</label>
              <input
                type="text"
                name="website"
                defaultValue={config.company_meta.website}
                placeholder="https://maadimarble.com"
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Tax ID / VAT Registration</label>
              <input
                type="text"
                name="tax_id"
                defaultValue={config.company_meta.tax_id}
                placeholder="e.g. 100-234-567"
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Commercial Reg. No.</label>
              <input
                type="text"
                name="commercial_reg_no"
                defaultValue={config.company_meta.commercial_reg_no}
                placeholder="e.g. CR-98231"
                disabled={!isAdmin}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Document Footer Note</label>
              <input
                type="text"
                name="footer_note"
                defaultValue={config.company_meta.footer_note}
                placeholder="Printed from WireCut OS"
                disabled={!isAdmin}
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-3">
              <label className={LABEL_CLS}>Factory Address</label>
              <input
                type="text"
                name="address"
                defaultValue={config.company_meta.address}
                placeholder="Shaq El-Thoban Industrial Zone, Maadi, Cairo, Egypt"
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
  { name: "Vercel Monochrome (Default)", primary: "", secondary: "", tertiary: "" },
  { name: "Industrial Amber", primary: "#fef08a", secondary: "#f59e0b", tertiary: "#34d399" },
  { name: "Royal Marble Blue", primary: "#bfdbfe", secondary: "#3b82f6", tertiary: "#2dd4bf" },
  { name: "Emerald Quarry", primary: "#a7f3d0", secondary: "#10b981", tertiary: "#38bdf8" },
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

  const [primary, setPrimary] = useState(config.appearance_config.brand_primary ?? "");
  const [secondary, setSecondary] = useState(config.appearance_config.brand_secondary ?? "");
  const [tertiary, setTertiary] = useState(config.appearance_config.brand_tertiary ?? "");

  return (
    <div className="space-y-space-md">
      <AdminOnlyNotice visible={!isAdmin} />
      <form action={formAction} className="space-y-space-md">
        <SettingsSectionCard
          icon="palette"
          title="Branding Palette, Theme & Density"
          subtitle="Customize global accent colors (applied live via CSS tokens), default dark/light mode, table density, and hero watermark."
          rightSlot={
            isAdmin && <SaveButton pending={isPending} label="Save Theme" />
          }
        >
          <ActionStatusBanner state={state} />

          <div className="flex flex-wrap gap-2">
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.name}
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
                {preset.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>Default Color Mode</label>
              <select
                name="default_theme"
                defaultValue={config.appearance_config.default_theme}
                disabled={!isAdmin}
                className={INPUT_CLS}
              >
                <option value="dark">Dark (Industrial Cockpit)</option>
                <option value="light">Light (Office / Print)</option>
                <option value="system">System Preference</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Primary Brand Hex</label>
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
                  placeholder="Default (#ffffff)"
                  disabled={!isAdmin}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>Secondary Accent Hex</label>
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
                  placeholder="Default (#ededed)"
                  disabled={!isAdmin}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>Success / Tertiary Hex</label>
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
                  placeholder="Default (#46a758)"
                  disabled={!isAdmin}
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
                  Show Logo Watermark in Banners
                </div>
                <div className="text-[11px] text-outline">
                  Displays subtle company watermark on dashboard hero headers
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
                  Compact Data Table Density
                </div>
                <div className="text-[11px] text-outline">
                  Tighter row spacing for high-density ERP ledger screens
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
                  Start With Collapsed Sidebar
                </div>
                <div className="text-[11px] text-outline">
                  Maximizes screen width on factory floor displays (Ctrl+B toggles)
                </div>
              </div>
            </label>
          </div>
        </SettingsSectionCard>
      </form>
    </div>
  );
}
