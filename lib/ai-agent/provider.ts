import type { AiProviderKind, AiProviderStatus } from "./types";

const DEFAULT_MODELS: Record<Exclude<AiProviderKind, "deterministic">, string> = {
  google: "gemini-3.8-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
};

function hasKey(val: string | undefined): boolean {
  return typeof val === "string" && val.trim().length > 0;
}

export function resolveAiProvider(
  env: Record<string, string | undefined> = process.env
): AiProviderStatus {
  const configured: Exclude<AiProviderKind, "deterministic">[] = [];
  if (hasKey(env.GOOGLE_GENERATIVE_AI_API_KEY)) configured.push("google");
  if (hasKey(env.OPENAI_API_KEY)) configured.push("openai");
  if (hasKey(env.ANTHROPIC_API_KEY)) configured.push("anthropic");

  const requested = (env.AI_PROVIDER ?? "auto").trim().toLowerCase();
  const customModel = hasKey(env.AI_MODEL) ? env.AI_MODEL!.trim() : null;

  if (requested === "deterministic" || configured.length === 0) {
    return {
      mode: "deterministic",
      provider: "deterministic",
      model: null,
      configuredProviders: configured,
    };
  }

  if (
    (requested === "google" || requested === "openai" || requested === "anthropic") &&
    configured.includes(requested)
  ) {
    return {
      mode: "llm",
      provider: requested,
      model: customModel ?? DEFAULT_MODELS[requested],
      configuredProviders: configured,
    };
  }

  const primary = configured[0];
  return {
    mode: "llm",
    provider: primary,
    model: customModel ?? DEFAULT_MODELS[primary],
    configuredProviders: configured,
  };
}
