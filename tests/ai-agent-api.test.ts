import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const {
  mockRequireRole,
  mockCreateUserServerClient,
  mockGetPlatformConfig,
  MockAuthError,
  MockForbiddenError,
} = vi.hoisted(() => {
  class MockAuthError extends Error {
    status = 401;
  }
  class MockForbiddenError extends Error {
    status = 403;
  }
  return {
    mockRequireRole: vi.fn(),
    mockCreateUserServerClient: vi.fn(),
    mockGetPlatformConfig: vi.fn(),
    MockAuthError,
    MockForbiddenError,
  };
});

vi.mock("../lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
}));

vi.mock("../lib/supabase/server", () => ({
  createUserServerClient: (...args: unknown[]) =>
    mockCreateUserServerClient(...args),
}));

vi.mock("../lib/platform-config-server", () => ({
  getPlatformConfig: (...args: unknown[]) => mockGetPlatformConfig(...args),
}));

import { POST as chatPost } from "../app/api/ai-agent/chat/route";
import { GET as memoryGet } from "../app/api/ai-agent/memory/route";
import { DEFAULT_PLATFORM_CONFIG } from "../lib/platform-config";

describe("AI Agent API routes RBAC, validation & graceful degradation", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockCreateUserServerClient.mockReset();
    mockGetPlatformConfig.mockReset();
    mockGetPlatformConfig.mockResolvedValue(DEFAULT_PLATFORM_CONFIG);
  });

  it("returns 403 when an operator or viewer calls /api/ai-agent/chat or /memory", async () => {
    mockRequireRole.mockRejectedValue(new MockForbiddenError("Permission denied"));
    const req = new NextRequest("http://localhost/api/ai-agent/chat", {
      method: "POST",
      body: JSON.stringify({ message: "Show margins" }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(403);

    const memRes = await memoryGet();
    expect(memRes.status).toBe(403);
  });

  it("returns 400 on invalid chat payload", async () => {
    mockRequireRole.mockResolvedValue({
      id: "00000000-0000-0000-0000-000000000001",
      email: "mgr@maadi.local",
      full_name: "Manager",
      role: "admin",
      is_active: true,
    });
    const req = new NextRequest("http://localhost/api/ai-agent/chat", {
      method: "POST",
      body: JSON.stringify({ message: "   " }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(400);
  });

  it("degrades gracefully with persistenceAvailable=false when migration 019 is not applied", async () => {
    mockRequireRole.mockResolvedValue({
      id: "00000000-0000-0000-0000-000000000001",
      email: "mgr@maadi.local",
      full_name: "Manager",
      role: "admin",
      is_active: true,
    });
    const missingErr = {
      code: "42P01",
      message: 'relation "public.ai_memory_notes" does not exist',
    };
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      limit: () => chain,
      then: (resolve: (v: unknown) => void) =>
        Promise.resolve({ data: null, error: missingErr }).then(resolve),
    };
    mockCreateUserServerClient.mockResolvedValue({ from: () => chain });

    const memRes = await memoryGet();
    expect(memRes.status).toBe(200);
    const body = await memRes.json();
    expect(body.persistenceAvailable).toBe(false);
    expect(body.notes).toEqual([]);
  });
});
