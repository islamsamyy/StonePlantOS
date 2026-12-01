import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  getDowntimeAndStops,
  getOrdersAndInventory,
  getStoneAndBlockAnalytics,
  getWirePerformance,
  searchFactoryMemory,
} from "../lib/ai-agent/tools";
import { DEFAULT_PLATFORM_CONFIG } from "../lib/platform-config";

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

vi.mock("../lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  AuthError: MockAuthError,
  ForbiddenError: MockForbiddenError,
}));

vi.mock("../lib/supabase/server", () => ({
  createUserServerClient: (...args: unknown[]) =>
    mockCreateUserServerClient(...args),
}));

import {
  PATCH as memoryPatch,
  DELETE as memoryDelete,
} from "../app/api/ai-agent/memory/[id]/route";
import { DELETE as convDelete } from "../app/api/ai-agent/conversations/[id]/route";

describe("Review fix regressions (8 Important findings)", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockCreateUserServerClient.mockReset();
  });

  it("Finding 1: getDowntimeAndStops avoids ISO gte on HH:MM stopped_at and excludes negative overlaps", async () => {
    const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
    const tableData: Record<string, unknown[]> = {
      operation_kpis: [{ operation_id: 101 }],
      downtime_gaps: [
        { operation_id: 101, gap_hours: 4.5, is_overlap: false, category: "Wire Change" },
        { operation_id: 101, gap_hours: -2.0, is_overlap: true, category: "Overlap" },
      ],
      operation_stops: [
        { operation_id: 101, category: "Power", duration_min: 60, stopped_at: "08:15" },
      ],
    };

    const supabase = {
      from: (table: string) => {
        const res = { data: tableData[table] ?? [], error: null };
        const chain: Record<string, unknown> = {
          select: (...args: unknown[]) => { calls.push({ table, method: "select", args }); return chain; },
          eq: (...args: unknown[]) => { calls.push({ table, method: "eq", args }); return chain; },
          neq: (...args: unknown[]) => { calls.push({ table, method: "neq", args }); return chain; },
          in: (...args: unknown[]) => { calls.push({ table, method: "in", args }); return chain; },
          gte: (...args: unknown[]) => { calls.push({ table, method: "gte", args }); return chain; },
          order: (...args: unknown[]) => { calls.push({ table, method: "order", args }); return chain; },
          limit: () => chain,
          then: (resolve: (v: unknown) => void) => Promise.resolve(res).then(resolve),
        };
        return chain;
      },
    } as never;

    const res = await getDowntimeAndStops({
      supabase,
      userId: "u1",
      locale: "en",
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    });

    const badGte = calls.find(
      (c) => c.table === "operation_stops" && c.method === "gte" && c.args[0] === "stopped_at"
    );
    expect(badGte).toBeUndefined();
    expect(res.summary.interCutGapHours).toBe(4.5);
    expect(res.summary.inOpStopHours).toBe(1);
    expect(res.summary.totalDowntimeHours).toBe(5.5);
  });

  it("Finding 2: getStoneAndBlockAnalytics counts slab_bundles with status === 'in_stock'", async () => {
    const tableData: Record<string, unknown[]> = {
      stone_kpis: [],
      raw_blocks: [{ status: "in_yard", volume_m3: 10 }],
      slab_bundles: [
        { status: "in_stock", area_m2: 120.5 },
        { status: "shipped", area_m2: 80 },
      ],
    };
    const supabase = {
      from: (table: string) => {
        const res = { data: tableData[table] ?? [], error: null };
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          limit: () => chain,
          then: (resolve: (v: unknown) => void) => Promise.resolve(res).then(resolve),
        };
        return chain;
      },
    } as never;

    const res = await getStoneAndBlockAnalytics({
      supabase,
      userId: "u1",
      locale: "en",
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    });
    expect(res.summary.availableSlabsM2).toBe(120.5);
  });

  it("Finding 3: getOrdersAndInventory excludes 'fulfilled' orders from open and overdue counts", async () => {
    const tableData: Record<string, unknown[]> = {
      orders: [
        { order_number: "ORD-1", status: "fulfilled", due_date: "2020-01-01" },
        { order_number: "ORD-2", status: "in_production", due_date: "2020-01-01" },
        { order_number: "ORD-3", status: "confirmed", due_date: "2099-01-01" },
      ],
      inventory_items: [],
    };
    const supabase = {
      from: (table: string) => {
        const res = { data: tableData[table] ?? [], error: null };
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          limit: () => chain,
          then: (resolve: (v: unknown) => void) => Promise.resolve(res).then(resolve),
        };
        return chain;
      },
    } as never;

    const res = await getOrdersAndInventory({
      supabase,
      userId: "u1",
      locale: "en",
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    });
    expect(res.summary.openOrders).toBe(2);
    expect(res.summary.overdueOrders).toBe(1);
  });

  it("Finding 4: descending KPI view queries pass nullsFirst: false", async () => {
    const orderCalls: Array<{ table: string; col: string; opts: unknown }> = [];
    const supabase = {
      from: (table: string) => {
        const res = { data: [], error: null };
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: (col: string, opts: unknown) => {
            orderCalls.push({ table, col, opts });
            return chain;
          },
          limit: () => chain,
          then: (resolve: (v: unknown) => void) => Promise.resolve(res).then(resolve),
        };
        return chain;
      },
    } as never;

    await getWirePerformance({
      supabase,
      userId: "u1",
      locale: "en",
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    });
    expect(orderCalls[0]?.opts).toEqual({ ascending: false, nullsFirst: false });
  });

  it("Finding 6: [id] routes return 503 on missing relation and 404 when DELETE deletes 0 rows", async () => {
    mockRequireRole.mockResolvedValue({
      id: "u1",
      email: "m@maadi.local",
      full_name: "Mgr",
      role: "supervisor",
      is_active: true,
    });

    const missingErr = { code: "42P01", message: 'relation "public.ai_memory_notes" does not exist' };
    const missingChain: Record<string, unknown> = {
      delete: () => missingChain,
      update: () => missingChain,
      eq: () => missingChain,
      select: () => missingChain,
      maybeSingle: () => Promise.resolve({ data: null, error: missingErr }),
      single: () => Promise.resolve({ data: null, error: missingErr }),
      then: (resolve: (v: unknown) => void) =>
        Promise.resolve({ data: null, error: missingErr }).then(resolve),
    };
    mockCreateUserServerClient.mockResolvedValue({ from: () => missingChain });

    const delConv = await convDelete(
      new NextRequest("http://localhost/api/ai-agent/conversations/1", { method: "DELETE" }),
      { params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000001" }) }
    );
    expect(delConv.status).toBe(503);

    const patchMem = await memoryPatch(
      new NextRequest("http://localhost/api/ai-agent/memory/1", {
        method: "PATCH",
        body: JSON.stringify({ is_pinned: true }),
      }),
      { params: Promise.resolve({ id: "1" }) }
    );
    expect(patchMem.status).toBe(503);

    // Non-owner delete (0 rows deleted) should return 404, not 200
    const emptyDelChain: Record<string, unknown> = {
      delete: () => emptyDelChain,
      eq: () => emptyDelChain,
      select: () => emptyDelChain,
      then: (resolve: (v: unknown) => void) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    };
    mockCreateUserServerClient.mockResolvedValue({ from: () => emptyDelChain });

    const delMem = await memoryDelete(
      new NextRequest("http://localhost/api/ai-agent/memory/99", { method: "DELETE" }),
      { params: Promise.resolve({ id: "99" }) }
    );
    expect(delMem.status).toBe(404);
  });

  it("Finding 7: searchFactoryMemory matches unpinned notes using tokenized query words", async () => {
    const notes = [
      {
        id: 1,
        title: "Wire W-12 on Galala",
        content: "Faster wear observed on hard Galala blocks",
        category: "wire",
        scope: "plant",
        is_pinned: false,
        is_active: true,
      },
    ];
    const supabase = {
      from: () => {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          then: (resolve: (v: unknown) => void) =>
            Promise.resolve({ data: notes, error: null }).then(resolve),
        };
        return chain;
      },
    } as never;

    const res = await searchFactoryMemory(
      {
        supabase,
        userId: "u1",
        locale: "en",
        days: 30,
        config: DEFAULT_PLATFORM_CONFIG,
      },
      "Show factory memory about Galala"
    );
    expect(res.summary.count).toBe(1);
  });

  it("Findings 5, 6 (RLS) & 8: verifies recent-20 reverse, non-blocking RLS select, and light-mode contrast classes", () => {
    const chatRoute = fs.readFileSync(
      path.join(process.cwd(), "app/api/ai-agent/chat/route.ts"),
      "utf8"
    );
    expect(chatRoute).toContain('order("created_at", { ascending: false })');
    expect(chatRoute).toContain(".reverse()");

    const migration = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/019_ai_agent_memory.sql"),
      "utf8"
    );
    const selectPolicy = migration.slice(
      migration.indexOf('CREATE POLICY "ai_memory_notes_select_mgr"'),
      migration.indexOf('DROP POLICY IF EXISTS "ai_memory_notes_insert_mgr"')
    );
    expect(selectPolicy).not.toContain("is_active = true");

    const workspace = fs.readFileSync(
      path.join(process.cwd(), "app/dashboard/ai-agent/components/AiAgentWorkspace.tsx"),
      "utf8"
    );
    expect(workspace).not.toMatch(/(?<!dark:)text-amber-200/);
    expect(workspace).not.toMatch(/(?<!dark:)text-rose-200/);
  });
});
