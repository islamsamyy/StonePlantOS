"use client";

import { useState, useTransition } from "react";
import { signInAction, signUpAction, resetPasswordAction } from "./actions";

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
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md bg-surface-container border border-outline-variant rounded-lg p-6 shadow-xl space-y-6">
        {/* Brand Header */}
        <div className="flex items-center gap-3 pb-4 border-b border-outline-variant">
          <div className="w-10 h-10 rounded bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-on-primary font-bold shadow">
            <span className="material-symbols-outlined text-[22px]">diamond</span>
          </div>
          <div>
            <h1 className="font-headline-md text-headline-md text-primary leading-tight">
              WireCut OS
            </h1>
            <p className="font-label-sm text-label-sm uppercase text-outline tracking-wider">
              Marbelila Multi-Wire Saw ERP
            </p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-surface-container-lowest p-1 rounded border border-outline-variant">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
              setMessage(null);
            }}
            className={`py-1.5 rounded font-label-sm text-label-sm uppercase transition-colors ${
              mode === "signin"
                ? "bg-primary-container text-on-primary-container font-semibold"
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
            className={`py-1.5 rounded font-label-sm text-label-sm uppercase transition-colors ${
              mode === "signup"
                ? "bg-primary-container text-on-primary-container font-semibold"
                : "text-outline hover:text-on-surface"
            }`}
          >
            First Setup / Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("reset");
              setError(null);
              setMessage(null);
            }}
            className={`py-1.5 rounded font-label-sm text-label-sm uppercase transition-colors ${
              mode === "reset"
                ? "bg-primary-container text-on-primary-container font-semibold"
                : "text-outline hover:text-on-surface"
            }`}
          >
            Reset Password
          </button>
        </div>

        {error && (
          <div className="p-3 rounded bg-error-container/20 border border-error text-error font-body-sm text-body-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div className="p-3 rounded bg-tertiary-container/20 border border-tertiary text-tertiary font-body-sm text-body-sm flex items-center gap-2">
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
                className="w-full h-10 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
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
              className="w-full h-10 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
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
                className="w-full h-10 px-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md focus:outline-none focus:border-secondary"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="w-full h-10 bg-secondary text-on-secondary rounded font-label-md text-label-md uppercase tracking-wider font-semibold hover:bg-secondary-fixed transition-colors disabled:opacity-50"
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
            <code className="text-primary">admin</code>.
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

