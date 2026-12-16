import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const {
  mockRequireRole,
  mockCreateServiceRoleClient,
  mockCreateUserServerClient,
  mockSaveOperationDataAction,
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
    mockCreateServiceRoleClient: vi.fn(),
    mockCreateUserServerClient: vi.fn(),
    mockSaveOperationDataAction: vi.fn(),
    MockAuthError,
    MockForbiddenError,
  };
});

vi.mock("@/lib/auth", () => ({
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  requireTenantRole: (...args: unknown[]) => mockRequireRole(...args),
}));

vi.mock("../lib/auth", () => ({
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  requireTenantRole: (...args: unknown[]) => mockRequireRole(...args),
}));

vi.mock("@/lib/db", () => ({
  createServiceRoleClient: (...args: unknown[]) =>
    mockCreateServiceRoleClient(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createUserServerClient: (...args: unknown[]) =>
    mockCreateUserServerClient(...args),
}));

vi.mock("../lib/supabase/server", () => ({
  createUserServerClient: (...args: unknown[]) =>
    mockCreateUserServerClient(...args),
}));

vi.mock("@/app/dashboard/operations/actions", () => ({
  saveOperationDataAction: (...args: unknown[]) =>
    mockSaveOperationDataAction(...args),
}));

vi.mock("@/lib/api-error", () => ({
  handleApiError: (err: unknown, fallback = "Internal server error") => {
    if (err instanceof MockAuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof MockForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : fallback },
      { status: 500 }
    );
  },
}));

vi.mock("../lib/api-error", () => ({
  handleApiError: (err: unknown, fallback = "Internal server error") => {
    if (err instanceof MockAuthError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof MockForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : fallback },
      { status: 500 }
    );
  },
}));

vi.mock("@/lib/machine-log", () => ({
  normalizeCleanedCsvFilename: (name: string) =>
    name.replace(/[^a-zA-Z0-9._-]/g, "_"),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { GET as healthGet } from "../app/api/health/route";
import { POST as saveOperationPost } from "../app/api/operations/save/route";
import { POST as uploadUrlPost } from "../app/api/ingest/upload-url/route";
import { DELETE as deleteIngestRoute } from "../app/api/ingest/delete/route";
import { GET as conversationsGet } from "../app/api/ai-agent/conversations/route";

describe("Core API routes coverage", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockCreateServiceRoleClient.mockReset();
    mockCreateUserServerClient.mockReset();
    mockSaveOperationDataAction.mockReset();
  });

  it("GET /api/health returns 200 when settings probe succeeds and 503 on DB error", async () => {
    mockCreateServiceRoleClient.mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: 1 }, error: null }),
          }),
        }),
      }),
    });
    const okRes = await healthGet();
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.ok).toBe(true);
    expect(okBody.status).toBe("healthy");

    mockCreateServiceRoleClient.mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: null,
              error: { message: "connection refused" },
            }),
          }),
        }),
      }),
    });
    const failRes = await healthGet();
    expect(failRes.status).toBe(503);
    const failBody = await failRes.json();
    expect(failBody.ok).toBe(false);
    expect(failBody.status).toBe("degraded");
  });

  it("POST /api/operations/save delegates to saveOperationDataAction and respects status", async () => {
    mockSaveOperationDataAction.mockResolvedValue({ ok: true, operationId: 42 });
    const req = new NextRequest("http://localhost/api/operations/save", {
      method: "POST",
      body: JSON.stringify({ machine_code: "MWS-01" }),
    });
    const res = await saveOperationPost(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, operationId: 42 });

    mockSaveOperationDataAction.mockResolvedValue({
      ok: false,
      error: "Unauthorized",
      status: 401,
    });
    const errRes = await saveOperationPost(
      new NextRequest("http://localhost/api/operations/save", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(errRes.status).toBe(401);
  });

  it("POST /api/ingest/upload-url enforces RBAC, validates filename, and returns signed URL", async () => {
    mockRequireRole.mockRejectedValue(new MockForbiddenError("Forbidden"));
    const forbiddenRes = await uploadUrlPost(
      new NextRequest("http://localhost/api/ingest/upload-url", {
        method: "POST",
        body: JSON.stringify({ filename: "log.csv" }),
      })
    );
    expect(forbiddenRes.status).toBe(403);

    mockRequireRole.mockResolvedValue({ id: "u1", role: "operator" });
    const badRes = await uploadUrlPost(
      new NextRequest("http://localhost/api/ingest/upload-url", {
        method: "POST",
        body: JSON.stringify({ filename: "" }),
      })
    );
    expect(badRes.status).toBe(400);

    mockCreateServiceRoleClient.mockReturnValue({
      storage: {
        from: () => ({
          createSignedUploadUrl: async () => ({
            data: { signedUrl: "https://signed.example/up", token: "tok" },
            error: null,
          }),
        }),
      },
    });
    const okRes = await uploadUrlPost(
      new NextRequest("http://localhost/api/ingest/upload-url", {
        method: "POST",
        body: JSON.stringify({ filename: "raw_log.CSV" }),
      })
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.ok).toBe(true);
    expect(body.signedUrl).toBe("https://signed.example/up");
  });

  it("DELETE /api/ingest/delete validates batchId and deletes batch", async () => {
    mockRequireRole.mockResolvedValue({ id: "u1", role: "admin", tenant_id: "t1" });
    const badRes = await deleteIngestRoute(
      new NextRequest("http://localhost/api/ingest/delete", {
        method: "DELETE",
      })
    );
    expect(badRes.status).toBe(400);

    const makeDeleteChain = () => {
      const chain: Record<string, unknown> = {
        eq: () => chain,
        then: (resolve: (v: { error: null }) => void) => resolve({ error: null }),
      };
      return chain;
    };
    const makeSelectChain = () => {
      const chain: Record<string, unknown> = {
        eq: () => chain,
        single: async () => ({
          data: { id: 12, storage_path: null },
          error: null,
        }),
      };
      return chain;
    };

    mockCreateServiceRoleClient.mockReturnValue({
      from: () => ({
        select: () => makeSelectChain(),
        delete: () => makeDeleteChain(),
      }),
    });
    const okRes = await deleteIngestRoute(
      new NextRequest("http://localhost/api/ingest/delete?batchId=12", {
        method: "DELETE",
      })
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true });
  });

  it("GET /api/ai-agent/conversations returns conversations for authorized managers", async () => {
    mockRequireRole.mockResolvedValue({ id: "u1", role: "admin" });
    mockCreateUserServerClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          order: () => ({
            limit: async () => ({
              data: [{ id: "c1", title: "Shift analysis" }],
              error: null,
            }),
          }),
        }),
      }),
    });
    const res = await conversationsGet();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.persistenceAvailable).toBe(true);
    expect(body.conversations).toHaveLength(1);
  });
});
