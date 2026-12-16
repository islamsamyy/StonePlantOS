import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const {
  mockRequireRole,
  mockCreateUserServerClient,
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

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/app/dashboard/operator-log/actions", () => ({
  saveOperatorShiftAction: vi.fn(),
}));

vi.mock("@/app/dashboard/downtime/actions", () => ({
  saveDowntimeReasonResultAction: vi.fn(),
}));

vi.mock("@/app/dashboard/groove-sheet/actions", () => ({
  quickAddCutRowAction: vi.fn(),
}));

import {
  completeStageRunAction,
  splitBundleAction,
  serializeBundleAction,
} from "../app/dashboard/floor-terminal/actions";
import { POST as offlineSyncPost } from "../app/api/offline-sync/route";

interface MockDbLog {
  inserts: Array<{ table: string; rows: unknown }>;
  rpcs: Array<{ fn: string; args: Record<string, unknown> }>;
  receipts: Map<string, Record<string, unknown>>;
}

function buildMockSupabase(log: MockDbLog) {
  return {
    from: (table: string) => {
      if (table === "offline_sync_receipts") {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => {
                const hit = log.receipts.get(val);
                return {
                  data: hit ? { client_id: val, result_json: hit } : null,
                  error: null,
                };
              },
            }),
          }),
          upsert: async (row: {
            client_id: string;
            result_json: Record<string, unknown>;
          }) => {
            log.receipts.set(row.client_id, row.result_json);
            return { error: null };
          },
        };
      }

      if (table === "stage_runs") {
        return {
          insert: (rows: Record<string, unknown>) => {
            log.inserts.push({ table, rows });
            const runCode =
              typeof rows.run_code === "string" ? rows.run_code : "SR-MWS-01-1";
            return {
              select: () => ({
                single: async () => ({
                  data: { id: 501, run_code: runCode },
                  error: null,
                }),
              }),
            };
          },
        };
      }

      if (
        table === "stage_run_inputs" ||
        table === "stage_consumptions" ||
        table === "inventory_movements"
      ) {
        return {
          insert: async (rows: unknown) => {
            log.inserts.push({ table, rows });
            return { error: null };
          },
        };
      }

      throw new Error(`Unexpected table ${table}`);
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      log.rpcs.push({ fn, args });
      if (fn === "split_bundle") {
        return { data: 888, error: null };
      }
      if (fn === "serialize_bundle_to_slabs") {
        return { data: 12, error: null };
      }
      return { data: null, error: { message: `Unknown rpc ${fn}` } };
    },
  };
}

const OPERATOR_USER = {
  id: "00000000-0000-0000-0000-000000000010",
  email: "op@maadi.local",
  full_name: "Floor Operator",
  role: "operator",
  is_active: true,
};

describe("Floor Terminal Server Actions & Offline Sync Integration", () => {
  let dbLog: MockDbLog;

  beforeEach(() => {
    mockRequireRole.mockReset();
    mockCreateUserServerClient.mockReset();
    dbLog = {
      inserts: [],
      rpcs: [],
      receipts: new Map(),
    };
  });

  it("permits operator role for completeStageRunAction, splitBundleAction, and serializeBundleAction", async () => {
    mockRequireRole.mockResolvedValue(OPERATOR_USER);
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(dbLog));

    const runRes = await completeStageRunAction({
      machine_code: "POL-01",
      stage_type: "polishing",
      run_code: "SR-POL-001",
      duration_hours: 2.5,
      source: "tablet",
      inputs: [{ bundle_id: 10, input_slabs_count: 15, output_slabs_count: 15, broken_count: 0 }],
      consumptions: [],
    });
    expect(runRes).toEqual({ ok: true, runId: 501, runCode: "SR-POL-001" });

    const splitRes = await splitBundleAction({
      bundle_id: 10,
      slabs_to_split: 4,
      new_grade: "B",
      new_stage: "resining",
    });
    expect(splitRes).toEqual({ ok: true, childBundleId: 888 });
    expect(dbLog.rpcs[0]).toEqual({
      fn: "split_bundle",
      args: {
        p_bundle_id: 10,
        p_slabs_to_split: 4,
        p_new_grade: "B",
        p_new_stage: "resining",
      },
    });

    const serRes = await serializeBundleAction({
      bundle_id: 10,
      default_length_mm: 3000,
      default_width_mm: 1800,
    });
    expect(serRes).toEqual({ ok: true, slabCount: 12 });
    expect(dbLog.rpcs[1]).toEqual({
      fn: "serialize_bundle_to_slabs",
      args: {
        p_bundle_id: 10,
        p_default_length_mm: 3000,
        p_default_width_mm: 1800,
      },
    });
    expect(mockRequireRole).toHaveBeenCalledWith(["admin", "supervisor", "operator"]);
  });

  it("rejects viewer role across all floor terminal actions", async () => {
    mockRequireRole.mockRejectedValue(new MockForbiddenError("Viewer role cannot mutate"));

    const runRes = await completeStageRunAction({
      machine_code: "POL-01",
      stage_type: "polishing",
      duration_hours: 1,
      source: "tablet",
      inputs: [{ bundle_id: 1, broken_count: 0 }],
      consumptions: [],
    });
    expect(runRes).toEqual({ ok: false, error: "Viewer role cannot mutate" });

    const splitRes = await splitBundleAction({
      bundle_id: 1,
      slabs_to_split: 2,
    });
    expect(splitRes).toEqual({ ok: false, error: "Viewer role cannot mutate" });

    const serRes = await serializeBundleAction({
      bundle_id: 1,
      default_length_mm: 2800,
      default_width_mm: 1600,
    });
    expect(serRes).toEqual({ ok: false, error: "Viewer role cannot mutate" });
  });

  it("rejects invalid inputs such as slabs_to_split <= 0 or empty inputs", async () => {
    mockRequireRole.mockResolvedValue(OPERATOR_USER);
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(dbLog));

    const badSplit = await splitBundleAction({
      bundle_id: 10,
      slabs_to_split: 0,
    });
    expect(badSplit.ok).toBe(false);

    const badSerialize = await serializeBundleAction({
      bundle_id: 10,
      default_length_mm: -100,
      default_width_mm: 1600,
    });
    expect(badSerialize.ok).toBe(false);

    const badRun = await completeStageRunAction({
      machine_code: "POL-01",
      stage_type: "polishing",
      duration_hours: 1,
      source: "tablet",
      inputs: [],
      consumptions: [],
    });
    expect(badRun.ok).toBe(false);
    expect(dbLog.inserts).toHaveLength(0);
    expect(dbLog.rpcs).toHaveLength(0);
  });

  it("inserts stage_runs, stage_run_inputs, stage_consumptions, and inventory_movements when auto_deduct_inventory is true", async () => {
    mockRequireRole.mockResolvedValue(OPERATOR_USER);
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(dbLog));

    const res = await completeStageRunAction({
      machine_code: "RES-01",
      stage_type: "resin",
      run_code: "SR-RES-101",
      duration_hours: 3,
      source: "tablet",
      auto_deduct_inventory: true,
      inputs: [
        {
          bundle_id: 42,
          input_slabs_count: 20,
          output_slabs_count: 19,
          broken_count: 1,
          input_area_m2: 96,
          output_area_m2: 91.2,
        },
      ],
      consumptions: [
        {
          inventory_item_id: 7,
          qty_used: 12.5,
          unit_cost_snapshot: 45,
          notes: "Epoxy AB",
        },
      ],
    });

    expect(res).toEqual({ ok: true, runId: 501, runCode: "SR-RES-101" });

    const tables = dbLog.inserts.map((i) => i.table);
    expect(tables).toEqual([
      "stage_runs",
      "stage_run_inputs",
      "stage_consumptions",
      "inventory_movements",
    ]);

    const movInsert = dbLog.inserts.find((i) => i.table === "inventory_movements");
    expect(movInsert?.rows).toEqual([
      {
        item_id: 7,
        movement_type: "issue",
        qty: 12.5,
        notes: "Epoxy AB",
        created_by: OPERATOR_USER.id,
      },
    ]);
  });

  it("handles POST /api/offline-sync with type stage_run_complete and deduplicates via offline_sync_receipts without double-deducting inventory", async () => {
    mockRequireRole.mockResolvedValue(OPERATOR_USER);
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(dbLog));

    const body = JSON.stringify({
      clientId: "stage-run-uuid-001",
      type: "stage_run_complete",
      payload: {
        machine_code: "RES-01",
        stage_type: "resin",
        run_code: "SR-OFFLINE-1",
        duration_hours: 2,
        source: "tablet",
        auto_deduct_inventory: true,
        inputs: [{ bundle_id: 42, input_slabs_count: 10, output_slabs_count: 10, broken_count: 0 }],
        consumptions: [{ inventory_item_id: 7, qty_used: 5, unit_cost_snapshot: 45 }],
      },
    });

    const firstResp = await offlineSyncPost(
      new NextRequest("http://localhost/api/offline-sync", {
        method: "POST",
        body,
      })
    );
    expect(firstResp.status).toBe(200);
    expect(await firstResp.json()).toEqual({
      ok: true,
      deduplicated: false,
      runId: 501,
      runCode: "SR-OFFLINE-1",
    });
    expect(dbLog.inserts.filter((i) => i.table === "inventory_movements")).toHaveLength(1);

    // Retry with same clientId: deduplicated, no second insert or inventory deduction
    const retryResp = await offlineSyncPost(
      new NextRequest("http://localhost/api/offline-sync", {
        method: "POST",
        body,
      })
    );
    expect(retryResp.status).toBe(200);
    expect(await retryResp.json()).toEqual({
      ok: true,
      deduplicated: true,
      runId: 501,
      runCode: "SR-OFFLINE-1",
    });
    expect(dbLog.inserts.filter((i) => i.table === "stage_runs")).toHaveLength(1);
    expect(dbLog.inserts.filter((i) => i.table === "inventory_movements")).toHaveLength(1);
  });
});
