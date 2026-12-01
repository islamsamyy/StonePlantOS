import { describe, it, expect } from "vitest";
import { resolveAiProvider } from "../lib/ai-agent/provider";
import {
  getCostingAndMargins,
  getWirePerformance,
  searchFactoryMemory,
  isMissingRelationError,
} from "../lib/ai-agent/tools";
import { DEFAULT_PLATFORM_CONFIG } from "../lib/platform-config";

function createMockSupabase(tableData: Record<string, { data: unknown; error?: unknown }>) {
  const buildChain = (table: string) => {
    const res = tableData[table] ?? { data: [], error: null };
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      gte: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => Promise.resolve(res),
      single: () => Promise.resolve(res),
      then: (resolve: (v: unknown) => void) => Promise.resolve(res).then(resolve),
    };
    return chain;
  };
  return { from: (table: string) => buildChain(table) } as never;
}

describe("AI Agent provider resolution & domain tools", () => {
  it("falls back to deterministic mode when no API keys are configured", () => {
    const status = resolveAiProvider({});
    expect(status.mode).toBe("deterministic");
    expect(status.provider).toBe("deterministic");
    expect(status.configuredProviders).toEqual([]);
  });

  it("auto-selects Google > OpenAI > Anthropic and respects AI_PROVIDER override", () => {
    const auto = resolveAiProvider({
      GOOGLE_GENERATIVE_AI_API_KEY: "test-google-key",
      OPENAI_API_KEY: "test-openai-key",
    });
    expect(auto.mode).toBe("llm");
    expect(auto.provider).toBe("google");

    const forced = resolveAiProvider({
      AI_PROVIDER: "openai",
      AI_MODEL: "gpt-4o",
      GOOGLE_GENERATIVE_AI_API_KEY: "test-google-key",
      OPENAI_API_KEY: "test-openai-key",
    });
    expect(forced.provider).toBe("openai");
    expect(forced.model).toBe("gpt-4o");
  });

  it("handles empty Supabase tables gracefully without NaN", async () => {
    const supabase = createMockSupabase({
      operation_cost_kpis: { data: [], error: null },
      cost_inputs: { data: [], error: null },
      wire_kpis: { data: [], error: null },
    });
    const ctx = {
      supabase,
      userId: "00000000-0000-0000-0000-000000000001",
      locale: "en" as const,
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    };
    const cost = await getCostingAndMargins(ctx);
    expect(cost.summary.operationsCount).toBe(0);
    expect(Number.isNaN(cost.summary.avgCostPerM2 as number)).toBe(false);

    const wire = await getWirePerformance(ctx);
    expect(wire.summary.totalWires).toBe(0);
  });

  it("detects missing migration tables gracefully in searchFactoryMemory", async () => {
    const missingErr = { code: "42P01", message: 'relation "public.ai_memory_notes" does not exist' };
    expect(isMissingRelationError(missingErr)).toBe(true);
    const supabase = createMockSupabase({
      ai_memory_notes: { data: null, error: missingErr },
    });
    const res = await searchFactoryMemory({
      supabase,
      userId: "00000000-0000-0000-0000-000000000001",
      locale: "en",
      days: 30,
      config: DEFAULT_PLATFORM_CONFIG,
    });
    expect(res.summary.notes).toEqual([]);
    expect(res.memoryWarning).toBeTruthy();
  });
});
