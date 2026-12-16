import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireRole, MockForbiddenError } = vi.hoisted(() => {
  class MockForbiddenError extends Error {
    status = 403;
  }
  return {
    mockRequireRole: vi.fn(),
    MockForbiddenError,
  };
});

vi.mock("@/lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  requireTenantRole: (...args: unknown[]) => mockRequireRole(...args),
  getCurrentProfile: vi.fn().mockResolvedValue(null),
  ForbiddenError: MockForbiddenError,
}));

vi.mock("@/lib/safe-action", () => ({
  safeAction: async (
    roles: string[],
    fn: (userId: string, profile: unknown) => Promise<unknown>,
    fallback = "Operation failed."
  ) => {
    try {
      const profile = await mockRequireRole(roles);
      return await fn(profile.id, profile);
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : fallback };
    }
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  createUserServerClient: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  createServiceRoleClient: vi.fn(),
}));

vi.mock("@/lib/platform-config-server", () => ({
  getPlatformConfig: vi.fn(),
}));

vi.mock("@/lib/lean", () => ({
  ANDON_PRESETS: [],
  shouldAutoLogAndonStop: () => false,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { saveDowntimeReasonResultAction } from "../app/dashboard/downtime/actions";
import { updateGlobalCostInputsAction } from "../app/dashboard/costing/actions";
import { updateCheckStatusAction } from "../app/dashboard/data-quality/actions";
import { updateAlertRuleAction } from "../app/dashboard/machine-health/actions";
import { deleteMaintenanceTaskAction } from "../app/dashboard/maintenance/actions";
import { deleteWireAction } from "../app/dashboard/wires/actions";
import { deleteStoneAction } from "../app/dashboard/stones/actions";
import { deleteInventoryItemAction } from "../app/dashboard/inventory/actions";
import { deleteRawBlockAction } from "../app/dashboard/block-yard/actions";
import { deleteAndonCallAction } from "../app/dashboard/lean/actions";
import { deleteOrderAction } from "../app/dashboard/orders/actions";
import { updateUserRoleAction } from "../app/dashboard/users/actions";

describe("Server Actions RBAC enforcement", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockRequireRole.mockRejectedValue(new MockForbiddenError("Permission denied"));
  });

  it("ActionResult server actions return { ok: false } when role is forbidden", async () => {
    const fd = new FormData();

    expect((await saveDowntimeReasonResultAction(fd)).ok).toBe(false);
    expect((await deleteMaintenanceTaskAction(null, fd)).ok).toBe(false);
    expect((await deleteWireAction(1)).ok).toBe(false);
    expect((await deleteStoneAction(1)).ok).toBe(false);
    expect((await deleteInventoryItemAction(1)).ok).toBe(false);
    expect((await deleteRawBlockAction(1)).ok).toBe(false);
    expect((await deleteAndonCallAction(1)).ok).toBe(false);
    expect((await deleteOrderAction(1)).ok).toBe(false);
  });

  it("Throwing server actions reject when role is forbidden", async () => {
    const fd = new FormData();

    await expect(updateGlobalCostInputsAction(fd)).rejects.toThrow("Permission denied");
    await expect(updateCheckStatusAction(fd)).rejects.toThrow("Permission denied");
    await expect(updateAlertRuleAction(fd)).rejects.toThrow("Permission denied");
    await expect(updateUserRoleAction(fd)).rejects.toThrow("Permission denied");
  });
});
