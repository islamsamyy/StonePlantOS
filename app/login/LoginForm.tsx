"use client";

import { useState, useTransition } from "react";
import { signInAction, signUpAction, resetPasswordAction } from "./actions";
import MaadiLogo from "@/app/components/MaadiLogo";
import ThemeToggle from "@/app/components/ThemeToggle";

export default function LoginForm({ nextPath }: { nextPath: string }) {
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

  return (
    <div className="relative min-h-screen bg-surface text-on-surface flex flex-col justify-center items-center p-6 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(var(--outline)_1px,transparent_1px)] [background-size:24px_24px]"
      />

      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle variant="pill" />
      </div>

      <div className="relative z-10 w-full max-w-md bg-surface-container border border-outline-variant rounded-2xl p-6 sm:p-7 shadow-xl space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-3 pb-5 border-b border-outline-variant">
          <MaadiLogo size="lg" />
          <div>
            <h1 className="font-headline-md text-headline-md font-semibold text-primary leading-tight">
              WireCut OS
            </h1>
            <p className="font-label-sm text-label-sm uppercase text-outline tracking-wider mt-0.5">
              Maadi Marble Multi-Wire Saw ERP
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
            Sign In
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
            First Setup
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
            Reset Pass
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
                Full Name
              </label>
              <input
                type="text"
                name="fullName"
                required
                placeholder="Plant Manager / Engineer"
                className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-label-sm text-label-sm uppercase text-on-surface-variant">
              Work Email
            </label>
            <input
              type="email"
              name="email"
              required
              placeholder="engineer@marbelila.com"
              className="w-full h-10 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
            />
          </div>

          {mode !== "reset" && (
            <div className="space-y-1">
              <label className="block font-label-sm text-label-sm uppercase text-on-surface-variant">
                Password
              </label>
              <input
                type="password"
                name="password"
                required
                minLength={6}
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
              ? "AUTHENTICATING..."
              : mode === "signin"
              ? "SIGN IN TO WIRECUT OS"
              : mode === "signup"
              ? "CREATE ACCOUNT (FIRST USER = ADMIN)"
              : "SEND PASSWORD RESET"}
          </button>
        </form>

        <div className="pt-3 border-t border-outline-variant/60 text-xs text-outline space-y-1">
          <p>
            <strong>Role-Based Access Control (RLS):</strong> First registered account is automatically promoted to{" "}
            <code className="text-primary font-semibold">admin</code>.
          </p>
          <p>
            Roles: <code className="text-on-surface-variant">admin</code> ·{" "}
            <code className="text-on-surface-variant">supervisor</code> ·{" "}
            <code className="text-on-surface-variant">operator</code> ·{" "}
            <code className="text-on-surface-variant">accountant</code> ·{" "}
            <code className="text-on-surface-variant">viewer</code>
          </p>
        </div>
      </div>
    </div>
  );
}
