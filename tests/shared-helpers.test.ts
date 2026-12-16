import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireRole, MockAuthError, MockForbiddenError } = vi.hoisted(() => {
  class MockAuthError extends Error {
    status = 401;
    constructor(message = "Authentication required or account deactivated.") {
      super(message);
      this.name = "AuthError";
    }
  }
  class MockForbiddenError extends Error {
    status = 403;
    constructor(message = "Permission denied.") {
      super(message);
      this.name = "ForbiddenError";
    }
  }
  return {
    mockRequireRole: vi.fn(),
    MockAuthError,
    MockForbiddenError,
  };
});

vi.mock("../lib/auth", () => ({
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

import { BadRequestError, handleApiError } from "../lib/api-error";
import { safeAction } from "../lib/safe-action";
import { readLocalStorage, writeLocalStorage } from "../lib/storage";

describe("shared helpers: api-error, safe-action, storage", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
  });

  it("handleApiError maps AuthError, ForbiddenError, BadRequestError, and unexpected errors", async () => {
    const res401 = handleApiError(new MockAuthError("Sign in required"));
    expect(res401.status).toBe(401);
    expect(await res401.json()).toEqual({ error: "Sign in required" });

    const res403 = handleApiError(new MockForbiddenError("No access"));
    expect(res403.status).toBe(403);
    expect(await res403.json()).toEqual({ error: "No access" });

    const res400 = handleApiError(new BadRequestError("Invalid input"));
    expect(res400.status).toBe(400);
    expect(await res400.json()).toEqual({ error: "Invalid input" });

    const res500 = handleApiError(new Error("DB timeout"));
    expect(res500.status).toBe(500);
    expect(await res500.json()).toEqual({ error: "DB timeout" });

    const resFallback = handleApiError("unknown", "Custom fallback", 502);
    expect(resFallback.status).toBe(502);
    expect(await resFallback.json()).toEqual({ error: "Custom fallback" });
  });

  it("safeAction enforces role, passes userId & profile, and catches thrown errors", async () => {
    mockRequireRole.mockResolvedValue({
      id: "user-1",
      email: "admin@marbelila.com",
      full_name: "Admin",
      role: "admin",
      is_active: true,
    });

    const okRes = await safeAction(["admin"], async (userId, profile) => ({
      ok: true,
      message: `Hello ${profile.full_name} (${userId})`,
    }));
    expect(okRes).toEqual({ ok: true, message: "Hello Admin (user-1)" });

    mockRequireRole.mockRejectedValue(new MockForbiddenError("Forbidden"));
    const errRes = await safeAction(["admin"], async () => ({
      ok: true,
      message: "unreachable",
    }));
    expect(errRes).toEqual({ ok: false, message: "Forbidden" });

    mockRequireRole.mockResolvedValue({ id: "user-1", role: "admin" });
    const nonErrorThrow = await safeAction(
      ["admin"],
      async () => {
        throw "boom";
      },
      "Fallback failure"
    );
    expect(nonErrorThrow).toEqual({ ok: false, message: "Fallback failure" });
  });

  it("readLocalStorage and writeLocalStorage handle missing window and storage errors gracefully", () => {
    expect(readLocalStorage("any-key")).toBeNull();
    expect(() => writeLocalStorage("any-key", "val")).not.toThrow();

    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    });

    writeLocalStorage("wirecut:test", "123");
    expect(readLocalStorage("wirecut:test")).toBe("123");

    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
    });
    expect(readLocalStorage("wirecut:test")).toBeNull();
    expect(() => writeLocalStorage("wirecut:test", "456")).not.toThrow();
    vi.unstubAllGlobals();
  });
});
