import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const {
  mockRequireRole,
  mockCreateUserServerClient,
  mockSaveOperatorShiftAction,
  mockSaveDowntimeReasonResultAction,
  mockQuickAddCutRowAction,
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
    mockSaveOperatorShiftAction: vi.fn(),
    mockSaveDowntimeReasonResultAction: vi.fn(),
    mockQuickAddCutRowAction: vi.fn(),
    MockAuthError,
    MockForbiddenError,
  };
});

vi.mock("@/lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
}));

vi.mock("@/lib/supabase/server", () => ({
  createUserServerClient: (...args: unknown[]) =>
    mockCreateUserServerClient(...args),
}));

vi.mock("@/app/dashboard/operator-log/actions", () => ({
  saveOperatorShiftAction: (...args: unknown[]) =>
    mockSaveOperatorShiftAction(...args),
}));

vi.mock("@/app/dashboard/downtime/actions", () => ({
  saveDowntimeReasonResultAction: (...args: unknown[]) =>
    mockSaveDowntimeReasonResultAction(...args),
}));

vi.mock("@/app/dashboard/groove-sheet/actions", () => ({
  quickAddCutRowAction: (...args: unknown[]) =>
    mockQuickAddCutRowAction(...args),
}));

import { POST } from "../app/api/offline-sync/route";

function buildMockSupabase(
  receiptStore: Map<string, Record<string, unknown>>,
  missingTable = false,
  upsertError: { message: string } | null = null
) {
  return {
    from: (table: string) => {
      if (table !== "offline_sync_receipts") {
        throw new Error(`Unexpected table ${table}`);
      }
      return {
        select: () => ({
          eq: (_col: string, val: string) => ({
            maybeSingle: async () => {
              if (missingTable) {
                return {
                  data: null,
                  error: { code: "42P01", message: "relation does not exist" },
                };
              }
              const hit = receiptStore.get(val);
              return {
                data: hit ? { client_id: val, result_json: hit } : null,
                error: null,
              };
            },
          }),
        }),
        upsert: async (row: { client_id: string; result_json: Record<string, unknown> }) => {
          if (upsertError) {
            return { error: upsertError };
          }
          receiptStore.set(row.client_id, row.result_json);
          return { error: null };
        },
      };
    },
  };
}

describe("POST /api/offline-sync — RBAC & Idempotent Deduplication", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockCreateUserServerClient.mockReset();
    mockSaveOperatorShiftAction.mockReset();
    mockSaveDowntimeReasonResultAction.mockReset();
    mockQuickAddCutRowAction.mockReset();
  });

  it("returns 401 when unauthenticated and 403 when forbidden", async () => {
    mockRequireRole.mockRejectedValueOnce(new MockAuthError("Sign in required"));
    const req1 = new NextRequest("http://localhost/api/offline-sync", {
      method: "POST",
      body: JSON.stringify({ clientId: "c1", type: "downtime_reason", payload: {} }),
    });
    expect((await POST(req1)).status).toBe(401);

    mockRequireRole.mockRejectedValueOnce(new MockForbiddenError("Viewer blocked"));
    const req2 = new NextRequest("http://localhost/api/offline-sync", {
      method: "POST",
      body: JSON.stringify({ clientId: "c2", type: "downtime_reason", payload: {} }),
    });
    expect((await POST(req2)).status).toBe(403);
  });

  it("deduplicates repeated retries with the same clientId without calling the mutation twice", async () => {
    const receipts = new Map<string, Record<string, unknown>>();
    mockRequireRole.mockResolvedValue({
      id: "00000000-0000-0000-0000-000000000001",
      email: "op@maadi.local",
      full_name: "Wang 2nd",
      role: "operator",
      is_active: true,
    });
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(receipts));
    mockSaveOperatorShiftAction.mockResolvedValue({
      ok: true,
      id: 77,
      operation_id: 130,
    });

    const body = JSON.stringify({
      clientId: "offline-uuid-1234",
      type: "operator_shift",
      payload: {
        operation_id: 130,
        operator_name: "Wang 2nd",
        started_at: "2026-12-06T08:00",
      },
    });

    // First attempt: executes action and stores receipt
    const firstResp = await POST(
      new NextRequest("http://localhost/api/offline-sync", {
        method: "POST",
        body,
      })
    );
    const firstJson = await firstResp.json();
    expect(firstResp.status).toBe(200);
    expect(firstJson).toEqual({
      ok: true,
      deduplicated: false,
      id: 77,
      operation_id: 130,
    });
    expect(mockSaveOperatorShiftAction).toHaveBeenCalledTimes(1);

    // Retry after dropped Wi-Fi: returns cached receipt, does NOT duplicate insert
    const retryResp = await POST(
      new NextRequest("http://localhost/api/offline-sync", {
        method: "POST",
        body,
      })
    );
    const retryJson = await retryResp.json();
    expect(retryResp.status).toBe(200);
    expect(retryJson).toEqual({
      ok: true,
      deduplicated: true,
      id: 77,
      operation_id: 130,
    });
    expect(mockSaveOperatorShiftAction).toHaveBeenCalledTimes(1);
  });

  it("degrades gracefully when offline_sync_receipts table is not yet migrated", async () => {
    const receipts = new Map<string, Record<string, unknown>>();
    mockRequireRole.mockResolvedValue({
      id: "00000000-0000-0000-0000-000000000001",
      email: "op@maadi.local",
      full_name: "Wang 2nd",
      role: "operator",
      is_active: true,
    });
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(receipts, true));
    mockSaveDowntimeReasonResultAction.mockResolvedValue({
      ok: true,
      message: "Saved",
    });

    const resp = await POST(
      new NextRequest("http://localhost/api/offline-sync", {
        method: "POST",
        body: JSON.stringify({
          clientId: "offline-uuid-9999",
          type: "downtime_reason",
          payload: { operationId: 130, category: "Maintenance", reason: "Belt" },
        }),
      })
    );
    const json = await resp.json();
    expect(resp.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(mockSaveDowntimeReasonResultAction).toHaveBeenCalledTimes(1);
  });

  it("returns 500 when persisting offline_sync_receipts fails", async () => {
    const receipts = new Map<string, Record<string, unknown>>();
    mockRequireRole.mockResolvedValue({
      id: "00000000-0000-0000-0000-000000000001",
      email: "op@maadi.local",
      full_name: "Wang 2nd",
      role: "operator",
      is_active: true,
    });
    mockCreateUserServerClient.mockResolvedValue(
      buildMockSupabase(receipts, false, {
        message: 'new row for relation "offline_sync_receipts" violates check constraint',
      })
    );
    mockSaveDowntimeReasonResultAction.mockResolvedValue({
      ok: true,
      message: "Saved",
    });

    const resp = await POST(
      new NextRequest("http://localhost/api/offline-sync", {
        method: "POST",
        body: JSON.stringify({
          clientId: "offline-uuid-err",
          type: "downtime_reason",
          payload: { operationId: 130, category: "Maintenance", reason: "Belt" },
        }),
      })
    );
    const json = await resp.json();
    expect(resp.status).toBe(500);
    expect(json.ok).toBe(false);
    expect(json.error).toContain("Failed to persist sync receipt");
  });
});
