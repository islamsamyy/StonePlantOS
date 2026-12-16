"use client";

import { useState, useTransition } from "react";
import { Check, CreditCard, Cpu, Sparkles, Users } from "lucide-react";
import { useLocale } from "@/app/components/LocaleProvider";
import { SAAS_PLANS, type PlanId } from "../../../lib/plans";
import type { QuotaCheckResult } from "../../../lib/quotas";
import { createCheckoutSessionAction } from "./actions";

export default function BillingClient({
  tenantName,
  tenantSlug,
  currentPlanId,
  subscriptionStatus,
  machinesQuota,
  usersQuota,
  checkoutStatus,
  canManageBilling,
}: {
  tenantName: string;
  tenantSlug: string;
  currentPlanId: PlanId;
  subscriptionStatus: string | null;
  machinesQuota: QuotaCheckResult;
  usersQuota: QuotaCheckResult;
  checkoutStatus: string | null;
  canManageBilling: boolean;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [selectedPlan, setSelectedPlan] = useState<PlanId | null>(null);

  const handleUpgrade = (planId: PlanId) => {
    setError(null);
    setSelectedPlan(planId);
    startTransition(async () => {
      const res = await createCheckoutSessionAction(planId);
      if (!res.ok) {
        setError(res.error);
        setSelectedPlan(null);
        return;
      }
      window.location.href = res.url;
    });
  };

  const machinePct = Math.min(
    100,
    Math.round((machinesQuota.current / Math.max(1, machinesQuota.limit)) * 100)
  );
  const usersPct = Math.min(
    100,
    Math.round((usersQuota.current / Math.max(1, usersQuota.limit)) * 100)
  );

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface flex items-center gap-2.5">
            <CreditCard className="h-6 w-6 text-primary" />
            {isAr ? "الباقة والاشتراك والاستهلاك" : "Plan, Usage & Billing"}
          </h1>
          <p className="text-sm text-outline mt-1">
            {isAr
              ? `المصنع: ${tenantName} (${tenantSlug}.wirecutos.com)`
              : `Workspace: ${tenantName} (${tenantSlug}.wirecutos.com)`}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary-container/20 px-4 py-1.5 text-xs font-semibold text-primary uppercase">
          <Sparkles className="h-3.5 w-3.5" />
          {SAAS_PLANS[currentPlanId].name}
          {subscriptionStatus ? ` · ${subscriptionStatus}` : ""}
        </div>
      </div>

      {checkoutStatus === "success" && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
          {isAr
            ? "تمت عملية الدفع بنجاح! سيتم تحديث حدود باقتك تلقائياً خلال ثوانٍ."
            : "Payment completed! Your workspace limits are updating automatically."}
        </div>
      )}
      {checkoutStatus === "canceled" && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
          {isAr ? "تم إلغاء عملية الدفع." : "Checkout was canceled."}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Live Usage Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-outline-variant bg-surface-container p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-on-surface flex items-center gap-2">
              <Cpu className="h-4 w-4 text-primary" />
              {isAr ? "ماكينات المنشار (Machines)" : "Saw Machines"}
            </span>
            <span className="text-sm font-semibold text-on-surface">
              {machinesQuota.current} / {machinesQuota.limit}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-surface-container-low overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                machinePct >= 90 ? "bg-amber-500" : "bg-primary"
              }`}
              style={{ width: `${machinePct}%` }}
            />
          </div>
          <p className="text-xs text-outline">
            {isAr
              ? `المتاح في باقتك الحالية: ${Math.max(0, machinesQuota.limit - machinesQuota.current)} ماكينة إضافية.`
              : `${Math.max(0, machinesQuota.limit - machinesQuota.current)} machine slots remaining on your current plan.`}
          </p>
        </div>

        <div className="rounded-2xl border border-outline-variant bg-surface-container p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-on-surface flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              {isAr ? "أعضاء الفريق النشطون" : "Active Team Members"}
            </span>
            <span className="text-sm font-semibold text-on-surface">
              {usersQuota.current} / {usersQuota.limit}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-surface-container-low overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                usersPct >= 90 ? "bg-amber-500" : "bg-primary"
              }`}
              style={{ width: `${usersPct}%` }}
            />
          </div>
          <p className="text-xs text-outline">
            {isAr
              ? `المتاح في باقتك الحالية: ${Math.max(0, usersQuota.limit - usersQuota.current)} مستخدم إضافي.`
              : `${Math.max(0, usersQuota.limit - usersQuota.current)} user seats remaining on your current plan.`}
          </p>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {(Object.values(SAAS_PLANS) as (typeof SAAS_PLANS)[PlanId][]).map((plan) => {
          const isCurrent = plan.id === currentPlanId;
          const features = isAr ? plan.featuresAr : plan.features;
          const isLoading = isPending && selectedPlan === plan.id;

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 transition-all ${
                isCurrent
                  ? "border-primary bg-primary-container/10 shadow-md"
                  : "border-outline-variant bg-surface-container"
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-on-surface">
                    {isAr ? plan.nameAr : plan.name}
                  </h2>
                  {isCurrent && (
                    <span className="rounded-full bg-primary text-on-primary px-2.5 py-0.5 text-[11px] font-semibold">
                      {isAr ? "الباقة الحالية" : "Current"}
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-on-surface">
                    ${plan.priceMonthlyUsd}
                  </span>
                  <span className="text-xs text-outline">
                    {isAr ? "/ شهرياً" : "/ month"}
                  </span>
                </div>

                <p className="text-xs text-outline">
                  {isAr ? plan.descriptionAr : plan.description}
                </p>

                <ul className="space-y-2 pt-2 border-t border-outline-variant/60">
                  {features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2 text-xs text-on-surface"
                    >
                      <Check className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-6">
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-low py-2.5 text-xs font-semibold text-outline cursor-not-allowed"
                  >
                    {isAr ? "باقتك الحالية" : "Active Plan"}
                  </button>
                ) : plan.id === "starter" ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-lg border border-outline-variant py-2.5 text-xs font-medium text-outline cursor-not-allowed"
                  >
                    {isAr ? "الباقة الأساسية" : "Base Plan"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canManageBilling || isPending}
                    onClick={() => handleUpgrade(plan.id)}
                    className="w-full rounded-lg bg-primary text-on-primary py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                  >
                    {isLoading
                      ? isAr
                        ? "جارٍ التحويل للدفع..."
                        : "Redirecting to Stripe..."
                      : isAr
                      ? `ترقية إلى ${plan.name}`
                      : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
