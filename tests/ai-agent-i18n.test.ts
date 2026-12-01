import { describe, it, expect } from "vitest";
import { AI_AGENT_EN, AI_AGENT_AR } from "../lib/i18n/dictionaries/ai-agent";
import { NAV_EN, NAV_AR } from "../lib/i18n/dictionaries/nav";
import { isModuleEnabled, DEFAULT_PLATFORM_CONFIG } from "../lib/platform-config";

describe("AI Agent i18n & platform config wiring", () => {
  it("has matching EN and AR keys for nav and ai-agent dictionaries", () => {
    expect(NAV_EN["nav.item.aiAgent"]).toBeTruthy();
    expect(NAV_AR["nav.item.aiAgent"]).toBeTruthy();
    expect(NAV_EN["nav.title.aiAgent"]).toBeTruthy();
    expect(NAV_AR["nav.title.aiAgent"]).toBeTruthy();
    expect(Object.keys(AI_AGENT_EN).sort()).toEqual(
      Object.keys(AI_AGENT_AR).sort()
    );
  });

  it("enables /dashboard/ai-agent by default in platform config", () => {
    expect(
      isModuleEnabled("/dashboard/ai-agent", DEFAULT_PLATFORM_CONFIG.feature_flags)
    ).toBe(true);
  });
});
