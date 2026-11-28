"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/components/ToastProvider";
import { useLocale } from "@/app/components/LocaleProvider";
import type { ActionResult } from "@/lib/platform-config";

export function useSettingsAction(
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>
) {
  const { pushToast } = useToast();
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, null);
  const lastRef = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (!state || state === lastRef.current) return;
    lastRef.current = state;
    pushToast(state.message, state.ok ? "success" : "error");
    if (state.ok) {
      router.refresh();
    }
  }, [state, pushToast, router]);

  return { state, formAction, isPending };
}

export function SettingsSectionCard({
  icon,
  title,
  subtitle,
  badge,
  rightSlot,
  children,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  rightSlot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="bg-surface-container rounded-xl p-space-md border border-outline-variant/60 space-y-space-md">
      <div className="flex items-start sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/40 flex-wrap">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-secondary/10 border border-secondary/25 text-secondary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {icon}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && (
              <p className="text-[12px] text-on-surface-variant mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
      </div>
      {children}
    </section>
  );
}

export function SaveButton({
  pending,
  disabled,
  label,
  icon = "save",
}: {
  pending: boolean;
  disabled?: boolean;
  label?: string;
  icon?: string;
}) {
  const { l } = useLocale();
  const effectiveLabel = label ?? l("Save Changes", "حفظ التغييرات");
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm text-xs uppercase font-bold inline-flex items-center gap-1.5 hover:bg-secondary-fixed disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
    >
      <span
        className={`material-symbols-outlined text-[15px] ${pending ? "animate-spin" : ""}`}
        aria-hidden="true"
      >
        {pending ? "progress_activity" : icon}
      </span>
      {pending ? l("Saving...", "جارٍ الحفظ...") : effectiveLabel}
    </button>
  );
}

export function AdminOnlyNotice({ visible }: { visible: boolean }) {
  const { l } = useLocale();
  if (!visible) return null;
  return (
    <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-warning-container border border-warning/40 text-xs text-on-surface">
      <span className="material-symbols-outlined text-warning text-[18px]">lock</span>
      <span>
        <strong>{l("Read-Only:", "للقراءة فقط:")}</strong>{" "}
        {l("This section requires the", "يتطلب هذا القسم صلاحية")}{" "}
        <code className="font-mono font-semibold">admin</code>{" "}
        {l(
          "role to modify. Supervisors can manage operational tabs (Machines, Shifts, Calibration, ERP Rules, and Lookups).",
          "للتعديل. يمكن للمشرفين إدارة التبويبات التشغيلية (الماكينات، الورديات، المعايرة، قواعد ERP، والقوائم)."
        )}
      </span>
    </div>
  );
}

export function ActionStatusBanner({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <div
      role="status"
      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs border ${
        state.ok
          ? "bg-tertiary/10 border-tertiary/40 text-tertiary"
          : "bg-error-container/50 border-error/50 text-error"
      }`}
    >
      <span className="material-symbols-outlined text-[16px]">
        {state.ok ? "check_circle" : "error"}
      </span>
      <span>{state.message}</span>
    </div>
  );
}

export const INPUT_CLS =
  "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-on-surface text-xs focus:border-secondary focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed transition-colors";

export const LABEL_CLS =
  "block text-[11px] font-semibold uppercase tracking-wider text-outline mb-1";
