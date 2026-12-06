import { describe, expect, it } from "vitest";
import {
  createClientId,
  isLikelyNetworkError,
  OFFLINE_QUEUE_EVENT,
} from "../lib/offline-queue";
import manifest from "../app/manifest";

describe("Shop-Floor PWA & Offline Queue", () => {
  it("generates unique client IDs for offline idempotency", () => {
    const a = createClientId();
    const b = createClientId();
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    expect(a).not.toBe(b);
  });

  it("detects common browser network failure errors", () => {
    expect(isLikelyNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isLikelyNetworkError(new Error("NetworkError when attempting to fetch"))).toBe(true);
    expect(isLikelyNetworkError(new Error("Load failed"))).toBe(true);
    expect(isLikelyNetworkError(new Error("Validation error: missing field"))).toBe(false);
    expect(isLikelyNetworkError("unknown")).toBe(false);
  });

  it("exposes a valid standalone PWA manifest with icons and shortcuts", () => {
    const m = manifest();
    expect(m.name).toContain("WireCut OS");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/dashboard");
    expect(m.icons?.length).toBeGreaterThanOrEqual(3);
    expect(m.shortcuts?.some((s) => s.url === "/dashboard/operator-log")).toBe(true);
    expect(m.shortcuts?.some((s) => s.url === "/dashboard/downtime")).toBe(true);
    expect(m.shortcuts?.some((s) => s.url === "/dashboard/groove-sheet")).toBe(true);
    expect(OFFLINE_QUEUE_EVENT).toBe("wirecut:offline-queue-changed");
  });
});
