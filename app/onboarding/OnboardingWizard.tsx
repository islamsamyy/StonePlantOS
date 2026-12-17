"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Check,
  Cog,
  Plus,
  Rocket,
  Upload,
  Users,
} from "lucide-react";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";
import LanguageSwitcher from "@/app/components/LanguageSwitcher";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  addOnboardingMachineAction,
  createFactoryAction,
  inviteOnboardingMemberAction,
} from "./actions";

export interface OnboardingTenant {
  id: string;
  slug: string;
  name: string;
  plantName: string;
  logoUrl: string;
  plan: string;
}

export interface OnboardingMachine {
  code: string;
  name: string;
  model: string | null;
  wireCount: number | null;
  grooveSetsCount: number;
}

interface InvitedMember {
  email: string;
  fullName: string;
  role: string;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export default function OnboardingWizard({
  userEmail,
  initialTenant,
  initialMachines,
}: {
  userEmail: string;
  initialTenant: OnboardingTenant | null;
  initialMachines: OnboardingMachine[];
}) {
  const router = useRouter();
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const [step, setStep] = useState<1 | 2 | 3>(
    initialTenant ? (initialMachines.length > 0 ? 3 : 2) : 1
  );
  const [tenant, setTenant] = useState<OnboardingTenant | null>(initialTenant);
  const [machines, setMachines] = useState<OnboardingMachine[]>(initialMachines);
  const [members, setMembers] = useState<InvitedMember[]>([]);

  // Step 1 form state
  const [companyName, setCompanyName] = useState(initialTenant?.name ?? "");
  const [plantName, setPlantName] = useState(initialTenant?.plantName ?? "");
  const [slug, setSlug] = useState(initialTenant?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(initialTenant?.slug));
  const [logoPreview, setLogoPreview] = useState<string | null>(
    initialTenant?.logoUrl && initialTenant.logoUrl !== "/stoneplant-logo.png"
      ? initialTenant.logoUrl
      : null
  );
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [currency, setCurrency] = useState("EGP");
  const [defaultLocale, setDefaultLocale] = useState(locale);

  // Step 2 form state
  const [machineCode, setMachineCode] = useState(
    initialMachines.length === 0 ? "MWS-01" : `MWS-0${initialMachines.length + 1}`
  );
  const [machineName, setMachineName] = useState(
    initialMachines.length === 0
      ? "Multi-Wire Saw #01"
      : `Multi-Wire Saw #0${initialMachines.length + 1}`
  );
  const [machineModel, setMachineModel] = useState("");
  const [wireCount, setWireCount] = useState("40");
  const [grooveSetsCount, setGrooveSetsCount] = useState("6");
  const [powerRatingKw, setPowerRatingKw] = useState("");

  // Step 3 form state
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [memberRole, setMemberRole] = useState("supervisor");

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const stepsMeta = [
    {
      num: 1 as const,
      title: isAr ? "بيانات المصنع واللوجو" : "Factory & Branding",
      icon: Building2,
    },
    {
      num: 2 as const,
      title: isAr ? "إضافة أول ماكينة" : "Add Saw Machine",
      icon: Cog,
    },
    {
      num: 3 as const,
      title: isAr ? "الفريق والانطلاق" : "Team & Launch",
      icon: Users,
    },
  ];

  const handleCompanyChange = (val: string) => {
    setCompanyName(val);
    if (!slugEdited) {
      setSlug(slugify(val));
    }
  };

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    setLogoFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const fd = new FormData();
    fd.set("companyName", companyName);
    fd.set("plantName", plantName || `${companyName} Plant`);
    fd.set("slug", slug || slugify(companyName));
    fd.set("currency", currency);
    fd.set("locale", defaultLocale);
    if (logoFile) {
      fd.set("logo", logoFile);
    }

    startTransition(async () => {
      const res = await createFactoryAction(fd);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setTenant(res.tenant);
      setStep(2);
    });
  };

  const handleAddMachine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setError(null);
    setSuccessMsg(null);
    const fd = new FormData();
    fd.set("tenantId", tenant.id);
    fd.set("code", machineCode);
    fd.set("name", machineName);
    if (machineModel) fd.set("model", machineModel);
    if (wireCount) fd.set("wireCount", wireCount);
    fd.set("grooveSetsCount", grooveSetsCount || "6");
    if (powerRatingKw) fd.set("powerRatingKw", powerRatingKw);

    startTransition(async () => {
      const res = await addOnboardingMachineAction(fd);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const nextList = [...machines, res.machine];
      setMachines(nextList);
      setMachineCode(`MWS-0${nextList.length + 1}`);
      setMachineName(`Multi-Wire Saw #0${nextList.length + 1}`);
      setMachineModel("");
      setPowerRatingKw("");
      setSuccessMsg(
        isAr
          ? `تمت إضافة الماكينة ${res.machine.code} بنجاح.`
          : `Machine ${res.machine.code} added.`
      );
    });
  };

  const handleInviteMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setError(null);
    setSuccessMsg(null);
    const fd = new FormData();
    fd.set("tenantId", tenant.id);
    fd.set("fullName", memberName);
    fd.set("email", memberEmail);
    fd.set("password", memberPassword);
    fd.set("role", memberRole);

    startTransition(async () => {
      const res = await inviteOnboardingMemberAction(fd);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setMembers((prev) => [...prev, res.member]);
      setMemberName("");
      setMemberEmail("");
      setMemberPassword("");
      setSuccessMsg(
        isAr
          ? `تمت إضافة ${res.member.fullName} إلى فريق المصنع.`
          : `${res.member.fullName} added to your factory team.`
      );
    });
  };

  const inputClass =
    "w-full rounded-lg bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary transition-colors";
  const labelClass =
    "block text-xs font-medium uppercase tracking-wider text-outline mb-1.5";

  return (
    <div className="relative min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(var(--outline)_1px,transparent_1px)] [background-size:24px_24px]"
      />

      {/* Top Controls */}
      <div className="fixed top-4 end-4 z-20 flex items-center gap-2">
        <LanguageSwitcher variant="pill" />
        <ThemeToggle variant="pill" />
      </div>

      <div className="relative z-10 w-full max-w-2xl space-y-6 py-8">
        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2">
          <MaadiLogo size="md" />
          <h1 className="text-2xl sm:text-3xl font-semibold text-on-surface tracking-tight">
            {isAr ? "إعداد مساحة مصنعك على WireCut OS" : "Set up your WireCut OS workspace"}
          </h1>
          <p className="text-sm text-outline">
            {isAr
              ? `مسجل الدخول كـ ${userEmail} — 3 خطوات سريعة للانطلاق`
              : `Signed in as ${userEmail} — 3 quick steps to launch`}
          </p>
        </div>

        {/* 3-Step Visual Stepper */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {stepsMeta.map((s) => {
            const Icon = s.icon;
            const isDone = step > s.num;
            const isCurrent = step === s.num;
            return (
              <div
                key={s.num}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-all ${
                  isCurrent
                    ? "bg-primary-container/20 border-primary text-on-surface shadow-xs"
                    : isDone
                    ? "bg-surface-container border-outline-variant text-on-surface"
                    : "bg-surface-container-low border-outline-variant/60 text-outline"
                }`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    isDone
                      ? "bg-emerald-500/20 text-emerald-500"
                      : isCurrent
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container text-outline"
                  }`}
                >
                  {isDone ? <Check className="h-4 w-4" /> : <Icon className="h-3.5 w-3.5" />}
                </div>
                <span className="text-xs sm:text-sm font-medium truncate">{s.title}</span>
              </div>
            );
          })}
        </div>

        {/* Main Card */}
        <div className="bg-surface-container border border-outline-variant rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
              {successMsg}
            </div>
          )}

          {/* STEP 1: FACTORY PROFILE & LOGO */}
          {step === 1 && (
            <form onSubmit={handleStep1Submit} className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-on-surface">
                  {isAr ? "1. معلومات المصنع والهوية البصرية" : "1. Factory Profile & Branding"}
                </h2>
                <p className="text-xs text-outline mt-0.5">
                  {isAr
                    ? "ستظهر هذه البيانات واللوجو في لوحة التحكم والتقارير الخاصة بمصنعك."
                    : "This branding appears across your dashboard, reports, and custom subdomain."}
                </p>
              </div>

              {/* Logo Upload */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-surface-container-low border border-dashed border-outline-variant">
                <div className="h-16 w-16 shrink-0 rounded-xl bg-surface-container border border-outline-variant flex items-center justify-center overflow-hidden">
                  {logoPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoPreview}
                      alt="Factory logo preview"
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <Building2 className="h-7 w-7 text-outline" />
                  )}
                </div>
                <div className="flex-1 space-y-1">
                  <p className="text-sm font-medium text-on-surface">
                    {isAr ? "شعار المصنع (Logo)" : "Factory Logo"}
                  </p>
                  <p className="text-xs text-outline">
                    {isAr
                      ? "PNG أو JPG أو SVG — بحد أقصى 2 ميجابايت (اختياري)"
                      : "PNG, JPG, WebP, or SVG — up to 2 MB (optional)"}
                  </p>
                  <label className="inline-flex items-center gap-1.5 mt-1.5 px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant text-xs font-medium text-on-surface hover:border-primary cursor-pointer transition-colors">
                    <Upload className="h-3.5 w-3.5" />
                    {isAr ? "رفع شعار المصنع" : "Upload Logo"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>
                    {isAr ? "اسم الشركة / المصنع *" : "Company / Factory Name *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => handleCompanyChange(e.target.value)}
                    placeholder={isAr ? "مثال: المعادي للرخام" : "e.g. Maadi Marble"}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    {isAr ? "اسم الفرع / المصنع *" : "Plant Name *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={plantName}
                    onChange={(e) => setPlantName(e.target.value)}
                    placeholder={isAr ? "مثال: مصنع شق الثعبان" : "e.g. Main Production Plant"}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>
                  {isAr ? "رابط مساحة العمل (Subdomain) *" : "Workspace URL Slug *"}
                </label>
                <div className="flex items-center rounded-lg bg-surface-container-low border border-outline-variant focus-within:border-primary overflow-hidden">
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugEdited(true);
                      setSlug(slugify(e.target.value));
                    }}
                    placeholder="maadi-marble"
                    className="flex-1 bg-transparent px-3.5 py-2.5 text-sm text-on-surface focus:outline-none"
                    dir="ltr"
                  />
                  <span className="px-3 py-2.5 text-xs text-outline bg-surface-container border-s border-outline-variant" dir="ltr">
                    .wirecutos.com
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>{isAr ? "العملة الافتراضية" : "Currency"}</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className={inputClass}
                  >
                    <option value="EGP">EGP — Egyptian Pound</option>
                    <option value="USD">USD — US Dollar</option>
                    <option value="EUR">EUR — Euro</option>
                    <option value="SAR">SAR — Saudi Riyal</option>
                    <option value="AED">AED — UAE Dirham</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{isAr ? "لغة النظام" : "Default Language"}</label>
                  <select
                    value={defaultLocale}
                    onChange={(e) => setDefaultLocale(e.target.value as "en" | "ar")}
                    className={inputClass}
                  >
                    <option value="en">English</option>
                    <option value="ar">العربية</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary text-on-primary px-5 py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                >
                  {isPending
                    ? isAr
                      ? "جارٍ الإنشاء..."
                      : "Creating workspace..."
                    : isAr
                    ? "حفظ والمتابعة للماكينات"
                    : "Save & Continue to Machines"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: ADD FIRST MACHINE */}
          {step === 2 && tenant && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-on-surface">
                    {isAr ? "2. تسجيل ماكينات المنشار" : "2. Register Your Saw Machines"}
                  </h2>
                  <p className="text-xs text-outline mt-0.5">
                    {isAr
                      ? "أضف أول ماكينة Multi-Wire Saw لبدء تتبع الإنتاج والأسلاك والـ KPIs."
                      : "Add your first multi-wire saw to start tracking production, wires, and KPIs."}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-primary-container/30 border border-primary/30 px-3 py-1 text-xs font-medium text-primary">
                  {machines.length} / 2 {isAr ? "ماكينات (Starter)" : "machines (Starter)"}
                </span>
              </div>

              {machines.length > 0 && (
                <div className="space-y-2">
                  {machines.map((m) => (
                    <div
                      key={m.code}
                      className="flex items-center justify-between rounded-xl bg-surface-container-low border border-outline-variant px-4 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <span className="rounded-md bg-emerald-500/15 text-emerald-500 px-2 py-0.5 text-xs font-mono font-semibold">
                          {m.code}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-on-surface">{m.name}</p>
                          <p className="text-xs text-outline">
                            {m.model ? `${m.model} · ` : ""}
                            {m.wireCount ? `${m.wireCount} wires · ` : ""}
                            {m.grooveSetsCount} groove sets
                          </p>
                        </div>
                      </div>
                      <Check className="h-4 w-4 text-emerald-500" />
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddMachine} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>{isAr ? "كود الماكينة *" : "Machine Code *"}</label>
                    <input
                      type="text"
                      required
                      value={machineCode}
                      onChange={(e) => setMachineCode(e.target.value.toUpperCase())}
                      placeholder="MWS-01"
                      className={inputClass}
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{isAr ? "اسم الماكينة *" : "Machine Name *"}</label>
                    <input
                      type="text"
                      required
                      value={machineName}
                      onChange={(e) => setMachineName(e.target.value)}
                      placeholder="Multi-Wire Saw #01"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={labelClass}>{isAr ? "الموديل" : "Model"}</label>
                    <input
                      type="text"
                      value={machineModel}
                      onChange={(e) => setMachineModel(e.target.value)}
                      placeholder="Pedrini / Breton"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{isAr ? "عدد الأسلاك" : "Wire Count"}</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={wireCount}
                      onChange={(e) => setWireCount(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{isAr ? "مجموعات الـ Grooves" : "Groove Sets"}</label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={grooveSetsCount}
                      onChange={(e) => setGrooveSetsCount(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary text-primary px-4 py-2 text-sm font-medium hover:bg-primary/10 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    {isPending
                      ? isAr
                        ? "جارٍ الإضافة..."
                        : "Adding..."
                      : isAr
                      ? "إضافة الماكينة"
                      : "Add Machine"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setSuccessMsg(null);
                      setStep(3);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary text-on-primary px-5 py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {machines.length > 0
                      ? isAr
                        ? "المتابعة للخطوة الأخيرة"
                        : "Continue to Team & Launch"
                      : isAr
                      ? "تخطي الآن"
                      : "Skip for now"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 3: INVITE TEAM & LAUNCH */}
          {step === 3 && tenant && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-on-surface">
                  {isAr ? "3. دعوة فريق العمل والانطلاق" : "3. Invite Team & Launch"}
                </h2>
                <p className="text-xs text-outline mt-0.5">
                  {isAr
                    ? "يمكنك إضافة مشرفين أو مشغلين الآن أو لاحقاً من صفحة إدارة المستخدمين."
                    : "Invite supervisors or operators now, or skip straight to your dashboard."}
                </p>
              </div>

              {/* Ready Summary */}
              <div className="flex items-center gap-4 rounded-xl bg-surface-container-low border border-outline-variant p-4">
                <div className="h-12 w-12 shrink-0 rounded-lg bg-surface-container border border-outline-variant flex items-center justify-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tenant.logoUrl}
                    alt={tenant.name}
                    className="h-full w-full object-contain p-1"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-on-surface truncate">
                    {tenant.name} — {tenant.plantName}
                  </p>
                  <p className="text-xs text-outline truncate" dir="ltr">
                    {tenant.slug}.wirecutos.com · {machines.length}{" "}
                    {machines.length === 1 ? "machine" : "machines"} · {tenant.plan} plan
                  </p>
                </div>
              </div>

              {members.length > 0 && (
                <div className="space-y-2">
                  {members.map((m) => (
                    <div
                      key={m.email}
                      className="flex items-center justify-between rounded-lg bg-surface-container-low border border-outline-variant px-3.5 py-2 text-xs"
                    >
                      <span className="font-medium text-on-surface">
                        {m.fullName} ({m.email})
                      </span>
                      <span className="uppercase text-primary font-semibold">{m.role}</span>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleInviteMember} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder={isAr ? "الاسم الكامل" : "Full Name"}
                    className={inputClass}
                  />
                  <input
                    type="email"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="supervisor@factory.com"
                    className={inputClass}
                    dir="ltr"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder={isAr ? "كلمة مرور مؤقتة (6+ أحرف)" : "Temporary password (6+ chars)"}
                    className={inputClass}
                  />
                  <select
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value)}
                    className={inputClass}
                  >
                    <option value="supervisor">{isAr ? "مشرف (Supervisor)" : "Supervisor"}</option>
                    <option value="operator">{isAr ? "مشغل (Operator)" : "Operator"}</option>
                    <option value="accountant">{isAr ? "محاسب (Accountant)" : "Accountant"}</option>
                    <option value="viewer">{isAr ? "مشاهد (Viewer)" : "Viewer"}</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant px-4 py-2 text-xs font-medium text-on-surface hover:border-primary disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? "إضافة عضو للفريق" : "Add Team Member"}
                </button>
              </form>

              <div className="pt-3 border-t border-outline-variant flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs text-outline hover:text-on-surface cursor-pointer"
                >
                  {isAr ? "← رجوع للماكينات" : "← Back to Machines"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    router.push("/dashboard");
                    router.refresh();
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary text-on-primary px-6 py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-md"
                >
                  <Rocket className="h-4 w-4" />
                  {isAr ? "الانتقال إلى لوحة التحكم" : "Launch Dashboard"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
