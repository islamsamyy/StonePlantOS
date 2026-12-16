"use client";

import { useState, useTransition } from "react";
import { signInAction, signUpAction, resetPasswordAction } from "./actions";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";
import LanguageSwitcher from "@/app/components/LanguageSwitcher";
import { useLocale } from "@/app/components/LocaleProvider";
import { translateRole } from "@/lib/i18n";

interface LoginBranding {
  logoUrl?: string;
  companyName?: string;
  platformTitle?: string;
  platformSubtitle?: string;
}

export default function LoginForm({
  nextPath,
  branding,
}: {
  nextPath: string;
  branding?: LoginBranding;
}) {
  const { locale, t } = useLocale();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      if (mode === "signin") {
        const res = await signInAction(formData);
        if (res?.error) setError(res.error);
      } else if (mode === "signup") {
        const res = await signUpAction(formData);
        if (res?.error) setError(res.error);
        if (res?.message) setMessage(res.message);
      } else {
        const res = await resetPasswordAction(formData);
        if (res?.error) setError(res.error);
        if (res?.message) setMessage(res.message);
      }
    });
  };

  const platformName =
    branding?.platformTitle &&
    !branding.platformTitle.toLowerCase().includes("wirecut")
      ? branding.platformTitle
      : "StonePlant OS";

  return (
    <div className="relative min-h-screen bg-surface text-on-surface flex flex-col justify-center items-center p-6 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(var(--outline)_1px,transparent_1px)] [background-size:24px_24px]"
      />

      <div className="fixed top-4 end-4 z-20 flex items-center gap-2">
        <LanguageSwitcher variant="pill" />
        <ThemeToggle variant="pill" />
      </div>

      <div className="relative z-10 w-full max-w-md bg-surface-container border border-outline-variant rounded-2xl p-6 sm:p-7 shadow-xl space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-3 pb-5 border-b border-outline-variant">
          <MaadiLogo
            size="lg"
            logoUrl="/stoneplant-logo.png"
            altText={branding?.companyName || "StonePlant OS"}
            titleText={branding?.platformTitle || "StonePlant OS"}
            subtitleText={branding?.platformSubtitle}
          />
          <div>
            <h1 className="font-headline-md text-headline-md font-semibold text-primary leading-tight">
              {platformName}
            </h1>
            <p className="font-label-sm text-label-sm uppercase text-outline tracking-wider mt-0.5">
              {branding?.companyName && branding.companyName !== "Maadi Marble"
                ? branding.companyName
                : locale === "ar"
                ? "النظام المتكامل لتكاليف وإدارة مصانع الأحجار"
                : "End-to-End 5-Station Stone Factory OS"}
            </p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-surface-container-low p-1 rounded-lg border border-outline-variant">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
              setMessage(null);
            }}
            className={`py-1.5 rounded-md font-label-sm text-label-sm uppercase transition-colors cursor-pointer ${
              mode === "signin"
                ? "bg-primary-container text-on-primary-container font-semibold shadow-xs"
                : "text-outline hover:text-on-surface"
            }`}
          >
            {t("login.tab.signin")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
              setMessage(null);
            }}
            className={`py-1.5 rounded-md font-label-sm text-label-sm uppercase transition-colors cursor-pointer ${
              mode === "signup"
                ? "bg-primary-container text-on-primary-container font-semibold shadow-xs"
                : "text-outline hover:text-on-surface"
            }`}
          >
            {t("login.tab.signup")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("reset");
              setError(null);
              setMessage(null);
            }}
            className={`py-1.5 rounded-md font-label-sm text-label-sm uppercase transition-colors cursor-pointer ${
              mode === "reset"
                ? "bg-primary-container text-on-primary-container font-semibold shadow-xs"
                : "text-outline hover:text-on-surface"
            }`}
          >
            {t("login.tab.reset")}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-error-container/25 border border-error text-error font-body-sm text-body-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div className="p-3 rounded-lg bg-tertiary-container/25 border border-tertiary text-tertiary font-body-sm text-body-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span>{message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />

          {mode === "signup" && (
            <div className="space-y-1">
              <label className="block font-label-sm text-label-sm uppercase text-on-surface-variant">
                {t("login.fullName")}
              </label>
              <input
                type="text"
                name="fullName"
                required
                placeholder={t("login.fullNamePlaceholder")}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-label-sm text-label-sm uppercase text-on-surface-variant">
              {t("login.workEmail")}
            </label>
            <input
              type="email"
              name="email"
              required
              dir="ltr"
              placeholder="engineer@marbelila.com"
              className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
            />
          </div>

          {mode !== "reset" && (
            <div className="space-y-1">
              <label className="block font-label-sm text-label-sm uppercase text-on-surface-variant">
                {t("login.password")}
              </label>
              <input
                type="password"
                name="password"
                required
                minLength={6}
                dir="ltr"
                placeholder="••••••••"
                className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="w-full h-10 bg-secondary text-on-secondary rounded-lg font-label-md text-label-md uppercase tracking-wider font-semibold hover:bg-secondary-fixed transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
          >
            {isPending
              ? t("login.authenticating")
              : mode === "signin"
                ? locale === "ar"
                  ? "تسجيل الدخول إلى StonePlant OS"
                  : "Sign In to StonePlant OS"
                : mode === "signup"
                  ? t("login.btn.signup")
                  : t("login.btn.reset")}
          </button>
        </form>

        <div className="pt-3 border-t border-outline-variant/60 text-xs text-outline space-y-1">
          <p>
            <strong>{t("login.rlsTitle")}</strong> {t("login.rlsDesc")}{" "}
            <code className="text-primary font-semibold">
              {translateRole("admin", locale)}
            </code>
            .
          </p>
          <p>
            {t("login.rolesLabel")}{" "}
            <code className="text-on-surface-variant">{translateRole("admin", locale)}</code> ·{" "}
            <code className="text-on-surface-variant">{translateRole("supervisor", locale)}</code> ·{" "}
            <code className="text-on-surface-variant">{translateRole("operator", locale)}</code> ·{" "}
            <code className="text-on-surface-variant">{translateRole("accountant", locale)}</code> ·{" "}
            <code className="text-on-surface-variant">{translateRole("viewer", locale)}</code>
          </p>
        </div>
      </div>
    </div>
  );
}
