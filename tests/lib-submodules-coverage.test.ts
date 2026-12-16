import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createUserServerClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: async () => ({ data: { user: null } }),
    },
  }),
}));

vi.mock("react", () => ({
  cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

import { AuthError, ForbiddenError, requireRole } from "../lib/auth";
import { isMachineLog } from "../lib/machine-log/shared";
import { parseMachineLogCsv } from "../lib/machine-log/parser";
import { analyzeTelemetryStops } from "../lib/machine-log/stops";
import { comparePlannedVsActualRecipe } from "../lib/machine-log/recipe";
import { aggregateMinuteBucketChannels } from "../lib/machine-log/telemetry-buckets";
import { buildExtendedDetailsPatch } from "../lib/machine-log/details";
import { createInitialDebounceState } from "../lib/wire-break-guard/debounce";
import { levelFromScore, buildRecommendedActions } from "../lib/wire-break-guard/evaluator";
import { r2, getNum, parseIsoMs } from "../lib/wire-break-guard/signals";
import { evaluatePreCutWireRisk } from "../lib/wire-break-guard/series-and-precut";
import { COMMON_EN, COMMON_AR } from "../lib/i18n/dictionaries/common";
import { DASHBOARD_EN, DASHBOARD_AR } from "../lib/i18n/dictionaries/dashboard";
import { ALERTS_EN, ALERTS_AR } from "../lib/i18n/dictionaries/alerts";
import { LOGIN_EN, LOGIN_AR } from "../lib/i18n/dictionaries/login";

describe("lib submodules direct unit coverage", () => {
  it("lib/auth exports AuthError (401), ForbiddenError (403), and requireRole rejects unauthenticated users", async () => {
    const authErr = new AuthError("Unauthenticated");
    expect(authErr.status).toBe(401);
    expect(authErr.name).toBe("AuthError");

    const forbErr = new ForbiddenError("Denied");
    expect(forbErr.status).toBe(403);
    expect(forbErr.name).toBe("ForbiddenError");

    await expect(requireRole(["admin"])).rejects.toBeInstanceOf(AuthError);
  });

  it("lib/machine-log submodules handle empty/minimal inputs cleanly", () => {
    expect(isMachineLog("col1,col2\n1,2\n")).toBe(false);

    expect(() =>
      parseMachineLogCsv("Time,Feed Pos(mm)\n00:00:00,10\n", {
        operationId: 1,
        cuttingDate: "2026-01-01",
      })
    ).toThrow(/Invalid machine log/);

    const stopAnalysis = analyzeTelemetryStops([]);
    expect(stopAnalysis).toBeDefined();

    const recipeComp = comparePlannedVsActualRecipe([], []);
    expect(recipeComp).toBeDefined();

    const bucket = aggregateMinuteBucketChannels([]);
    expect(typeof bucket).toBe("object");

    expect(typeof buildExtendedDetailsPatch).toBe("function");
  });

  it("lib/wire-break-guard submodules compute signals, levels, and debounce state", () => {
    expect(r2(1.236)).toBe(1.24);
    expect(getNum({ "Main Current(A)": 42.5 }, /main\s*current/i)).toBe(42.5);
    expect(parseIsoMs("2026-01-01T00:00:00Z")).toBeGreaterThan(0);
    expect(parseIsoMs(null)).toBeNull();

    const lowLevel = levelFromScore(10);
    const critLevel = levelFromScore(85);
    expect(lowLevel).toBeDefined();
    expect(critLevel).toBeDefined();

    const rec = buildRecommendedActions(critLevel, 2);
    expect(rec.en.length).toBeGreaterThan(0);
    expect(rec.ar.length).toBeGreaterThan(0);

    const debounce = createInitialDebounceState();
    expect(debounce).toBeDefined();
    expect(typeof evaluatePreCutWireRisk).toBe("function");
  });

  it("lib/i18n dictionaries have matching EN and AR key sets", () => {
    expect(Object.keys(COMMON_EN).sort()).toEqual(Object.keys(COMMON_AR).sort());
    expect(Object.keys(DASHBOARD_EN).sort()).toEqual(Object.keys(DASHBOARD_AR).sort());
    expect(Object.keys(ALERTS_EN).sort()).toEqual(Object.keys(ALERTS_AR).sort());
    expect(Object.keys(LOGIN_EN).sort()).toEqual(Object.keys(LOGIN_AR).sort());
  });
});
