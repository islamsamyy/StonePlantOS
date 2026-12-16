import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const {
  mockRequireRole,
  mockCreateUserServerClient,
  mockRevalidatePath,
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
    mockRevalidatePath: vi.fn(),
    MockAuthError,
    MockForbiddenError,
  };
});

vi.mock("@/lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
}));

vi.mock("../lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
}));

vi.mock("@/lib/safe-action", async () => await import("../lib/safe-action"));
vi.mock("@/lib/platform-config", async () => await import("../lib/platform-config"));
vi.mock("@/lib/stoneplant", async () => await import("../lib/stoneplant"));

vi.mock("@/lib/supabase/server", () => ({
  createUserServerClient: (...args: unknown[]) =>
    mockCreateUserServerClient(...args),
}));

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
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
import {
  createRawBlockAction,
  createSlabBundleAction,
  updateSlabBundleStatusAction,
} from "../app/dashboard/block-yard/actions";
import { upsertMachineAction } from "../app/dashboard/settings/actions";
import { POST as offlineSyncPost } from "../app/api/offline-sync/route";

interface MockDbLog {
  inserts: Array<{ table: string; rows: unknown }>;
  updates: Array<{ table: string; values: unknown }>;
  upserts: Array<{ table: string; values: unknown }>;
  rpcs: Array<{ fn: string; args: Record<string, unknown> }>;
  receipts: Map<string, Record<string, unknown>>;
}

function buildMockSupabase(
  log: MockDbLog,
  options: { receiptUpsertError?: { message: string } | null } = {}
) {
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
            if (options.receiptUpsertError) {
              return { error: options.receiptUpsertError };
            }
            log.receipts.set(row.client_id, row.result_json);
            return { error: null };
          },
        };
      }

      if (table === "stones") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { name: "Galala Classic" },
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === "raw_blocks" || table === "slab_bundles") {
        return {
          insert: async (rows: unknown) => {
            log.inserts.push({ table, rows });
            return { error: null };
          },
          update: (values: unknown) => ({
            eq: async () => {
              log.updates.push({ table, values });
              return { error: null };
            },
          }),
        };
      }

      if (table === "machines") {
        return {
          update: (values: unknown) => ({
            neq: async () => {
              log.updates.push({ table, values });
              return { error: null };
            },
          }),
          upsert: async (values: unknown) => {
            log.upserts.push({ table, values });
            return { error: null };
          },
        };
      }

      throw new Error(`Unexpected table ${table}`);
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      log.rpcs.push({ fn, args });
      if (fn === "complete_stage_run") {
        const p = (args.p_payload ?? {}) as Record<string, unknown>;
        const runCode =
          typeof p.run_code === "string" ? p.run_code : "SR-MWS-01-1";
        const autoSplit = p.auto_split as Record<string, unknown> | null | undefined;
        return {
          data: {
            run_id: 501,
            run_code: runCode,
            child_bundle_id: autoSplit ? 888 : null,
          },
          error: null,
        };
      }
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
  tenant_id: null,
};

describe("Floor Terminal Server Actions & Offline Sync Integration", () => {
  let dbLog: MockDbLog;

  beforeEach(() => {
    mockRequireRole.mockReset();
    mockCreateUserServerClient.mockReset();
    mockRevalidatePath.mockReset();
    dbLog = {
      inserts: [],
      updates: [],
      upserts: [],
      rpcs: [],
      receipts: new Map(),
    };
  });

  it("permits operator role for completeStageRunAction, splitBundleAction, and serializeBundleAction and revalidates block-yard & slabs", async () => {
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
    expect(dbLog.rpcs[0]?.fn).toBe("complete_stage_run");

    const splitRes = await splitBundleAction({
      bundle_id: 10,
      slabs_to_split: 4,
      new_grade: "B",
      new_stage: "resining",
    });
    expect(splitRes).toEqual({ ok: true, childBundleId: 888 });
    expect(dbLog.rpcs[1]).toEqual({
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
    expect(dbLog.rpcs[2]).toEqual({
      fn: "serialize_bundle_to_slabs",
      args: {
        p_bundle_id: 10,
        p_default_length_mm: 3000,
        p_default_width_mm: 1800,
      },
    });
    expect(mockRequireRole).toHaveBeenCalledWith(["admin", "supervisor", "operator"]);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/block-yard");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/slabs");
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

  it("invokes complete_stage_run RPC atomically with auto_deduct_inventory and auto_split options", async () => {
    mockRequireRole.mockResolvedValue(OPERATOR_USER);
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(dbLog));

    const res = await completeStageRunAction({
      machine_code: "RES-01",
      stage_type: "resin",
      run_code: "SR-RES-101",
      duration_hours: 3,
      source: "tablet",
      auto_deduct_inventory: true,
      auto_split: {
        bundle_id: 42,
        slabs_to_split: 4,
        new_grade: "B",
      },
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

    expect(res).toEqual({
      ok: true,
      runId: 501,
      runCode: "SR-RES-101",
      childBundleId: 888,
    });

    expect(dbLog.rpcs).toHaveLength(1);
    expect(dbLog.rpcs[0]).toEqual({
      fn: "complete_stage_run",
      args: {
        p_payload: expect.objectContaining({
          actor_id: OPERATOR_USER.id,
          run_code: "SR-RES-101",
          machine_code: "RES-01",
          stage_type: "resin",
          auto_deduct_inventory: true,
          auto_split: {
            bundle_id: 42,
            slabs_to_split: 4,
            new_grade: "B",
          },
          consumptions: [
            {
              inventory_item_id: 7,
              qty_used: 12.5,
              unit_cost_snapshot: 45,
              notes: "Epoxy AB",
            },
          ],
        }),
      },
    });
  });

  it("handles POST /api/offline-sync with type stage_run_complete (including auto_split) and deduplicates retries", async () => {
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
        auto_split: {
          bundle_id: 42,
          slabs_to_split: 2,
          new_grade: "B",
        },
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
    expect(dbLog.rpcs.filter((r) => r.fn === "complete_stage_run")).toHaveLength(1);

    // Retry with same clientId: deduplicated, no second RPC call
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
    expect(dbLog.rpcs.filter((r) => r.fn === "complete_stage_run")).toHaveLength(1);
  });

  it("supports gross dims, transport/squaring costs, rawBlockId, and in_process/consumed statuses in Block Yard actions", async () => {
    mockRequireRole.mockResolvedValue({ ...OPERATOR_USER, role: "supervisor" });
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(dbLog));

    const blkFd = new FormData();
    blkFd.set("blockCode", "BLK-2026-99");
    blkFd.set("stoneId", "1");
    blkFd.set("lengthMm", "2800");
    blkFd.set("widthMm", "1600");
    blkFd.set("heightMm", "1500");
    blkFd.set("grossLengthMm", "2950");
    blkFd.set("grossWidthMm", "1750");
    blkFd.set("grossHeightMm", "1650");
    blkFd.set("purchaseCost", "2400");
    blkFd.set("transportCost", "350");
    blkFd.set("squaringCost", "180");
    const blkRes = await createRawBlockAction(null, blkFd);
    expect(blkRes.ok).toBe(true);
    expect(dbLog.inserts[0]).toEqual({
      table: "raw_blocks",
      rows: expect.objectContaining({
        block_code: "BLK-2026-99",
        gross_length_mm: 2950,
        gross_width_mm: 1750,
        gross_height_mm: 1650,
        transport_cost: 350,
        squaring_cost: 180,
      }),
    });

    const bndFd = new FormData();
    bndFd.set("bundleCode", "BND-99");
    bndFd.set("stoneId", "1");
    bndFd.set("rawBlockId", "14");
    bndFd.set("slabCount", "20");
    bndFd.set("areaM2", "85");
    const bndRes = await createSlabBundleAction(null, bndFd);
    expect(bndRes.ok).toBe(true);
    expect(dbLog.inserts[1]).toEqual({
      table: "slab_bundles",
      rows: expect.objectContaining({
        bundle_code: "BND-99",
        raw_block_id: 14,
      }),
    });

    const stFd = new FormData();
    stFd.set("id", "55");
    stFd.set("status", "in_process");
    expect((await updateSlabBundleStatusAction(null, stFd)).ok).toBe(true);

    stFd.set("status", "consumed");
    expect((await updateSlabBundleStatusAction(null, stFd)).ok).toBe(true);
  });

  it("persists machine_type, stage_type, input_mode, depreciation_per_h, and labour_rate_per_h in upsertMachineAction", async () => {
    mockRequireRole.mockResolvedValue({ ...OPERATOR_USER, role: "admin" });
    mockCreateUserServerClient.mockResolvedValue(buildMockSupabase(dbLog));

    const fd = new FormData();
    fd.set("code", "RESIN-01");
    fd.set("name", "Auto Resin Line 1");
    fd.set("machine_type", "resin_line");
    fd.set("stage_type", "resin");
    fd.set("input_mode", "tablet_manual");
    fd.set("depreciation_per_h", "28.5");
    fd.set("labour_rate_per_h", "19.25");

    const res = await upsertMachineAction(null, fd);
    expect(res.ok).toBe(true);
    expect(dbLog.upserts[0]).toEqual({
      table: "machines",
      values: expect.objectContaining({
        code: "RESIN-01",
        machine_type: "resin_line",
        stage_type: "resin",
        input_mode: "tablet_manual",
        depreciation_per_h: 28.5,
        labour_rate_per_h: 19.25,
      }),
    });
  });
});
