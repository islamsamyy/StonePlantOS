import { describe, it, expect } from "vitest";
import { detectIntentAndParams } from "../lib/ai-agent/deterministic";
import { runAiAgentTurn } from "../lib/ai-agent/engine";
import { DEFAULT_PLATFORM_CONFIG } from "../lib/platform-config";

function createEmptySupabase() {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    gte: () => chain,
    order: () => chain,
    limit: () => chain,
    insert: () => chain,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    single: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (v: unknown) => void) =>
      Promise.resolve({ data: [], error: null }).then(resolve),
  };
  return { from: () => chain } as never;
}

describe("AI Agent bilingual deterministic classifier & engine fallback", () => {
  it("classifies English costing and wire intents with time window", () => {
    const parsed = detectIntentAndParams(
      "Show costing margin and wire wear over last 7 days",
      "en"
    );
    expect(parsed.locale).toBe("en");
    expect(parsed.daysOverride).toBe(7);
    expect(parsed.intents).toContain("costing");
    expect(parsed.intents).toContain("wires");
  });

  it("classifies Arabic queries and Arabic memory-save commands", () => {
    const costAr = detectIntentAndParams(
      "ما هي تكلفة المتر والتوقفات آخر 7 أيام؟",
      "en"
    );
    expect(costAr.locale).toBe("ar");
    expect(costAr.daysOverride).toBe(7);
    expect(costAr.intents).toContain("costing");
    expect(costAr.intents).toContain("downtime");

    const memAr = detectIntentAndParams(
      "تذكر: السلك W-12 تآكل بسرعة على رخام الجلالة",
      "ar"
    );
    expect(memAr.memorySavePayload).not.toBeNull();
    expect(memAr.memorySavePayload?.content).toContain("W-12");
    expect(memAr.memorySavePayload?.category).toBe("wire");
  });

  it("falls back to deterministic analyst when LLM runner throws", async () => {
    const out = await runAiAgentTurn({
      ctx: {
        supabase: createEmptySupabase(),
        userId: "00000000-0000-0000-0000-000000000001",
        locale: "en",
        days: 30,
        config: DEFAULT_PLATFORM_CONFIG,
      },
      message: "Give me an executive overview",
      history: [],
      preferOffline: false,
      llmRunner: async () => {
        throw new Error("Simulated provider timeout");
      },
    });
    expect(out.mode).toBe("deterministic");
    expect(out.fallbackNotice).toBeTruthy();
    expect(out.content.length).toBeGreaterThan(10);
  });
});
