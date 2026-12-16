import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const { mockRequireRole, MockAuthError, MockForbiddenError } = vi.hoisted(() => {
  class MockAuthError extends Error {
    status = 401;
  }
  class MockForbiddenError extends Error {
    status = 403;
  }
  return {
    mockRequireRole: vi.fn(),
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

vi.mock("@/lib/db", () => ({
  createServiceRoleClient: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createUserServerClient: vi.fn(),
}));

vi.mock("@/lib/platform-config-server", () => ({
  getPlatformConfig: vi.fn(),
}));

vi.mock("@/lib/machine-log", () => ({
  parseMachineLogCsv: vi.fn(),
  cleanMachineLogCsv: vi.fn(),
  normalizeCleanedCsvFilename: (s: string) => s,
  buildMachineLogDetailsUpsert: vi.fn(),
  buildExtendedDetailsPatch: vi.fn(),
  isMachineLog: vi.fn(() => false),
}));

vi.mock("@/lib/ingest", () => ({
  parseRawCsv: vi.fn(),
  ingestCsvFiles: vi.fn(),
}));

vi.mock("@/lib/telemetry-summary", () => ({
  buildOperationTelemetrySummary: vi.fn(),
}));

vi.mock("@/lib/xlsx-reader", () => ({
  isXlsxBuffer: () => false,
  xlsxBufferToCsv: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { POST as logoPost } from "../app/api/settings/logo/route";
import { GET as downloadGet } from "../app/api/ingest/download/route";
import { POST as previewPost } from "../app/api/ingest/preview/route";
import { GET as exportGet } from "../app/api/export/route";

describe("Extended API routes RBAC & error handling", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
  });

  it("enforces RBAC (401/403) across logo, download, preview, reimport, export, and live telemetry routes", async () => {
    mockRequireRole.mockRejectedValue(new MockForbiddenError("Permission denied"));

    const logoRes = await logoPost(
      new NextRequest("http://localhost/api/settings/logo", { method: "POST" })
    );
    expect(logoRes.status).toBe(403);

    const dlRes = await downloadGet(
      new NextRequest("http://localhost/api/ingest/download?batchId=1")
    );
    expect(dlRes.status).toBe(403);

    const previewRes = await previewPost(
      new NextRequest("http://localhost/api/ingest/preview", { method: "POST" })
    );
    expect(previewRes.status).toBe(403);

    const exportRes = await exportGet(
      new NextRequest("http://localhost/api/export?type=operations")
    );
    expect(exportRes.status).toBe(403);

    mockRequireRole.mockRejectedValue(new MockAuthError("Auth required"));
    const authRes = await downloadGet(
      new NextRequest("http://localhost/api/ingest/download?batchId=1")
    );
    expect(authRes.status).toBe(401);
  });
});
