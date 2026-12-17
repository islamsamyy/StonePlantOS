import crypto from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  getPlanDefinition,
  SAAS_PLANS,
} from "../lib/plans";
import { verifyStripeWebhookSignature } from "../lib/stripe-webhook";

describe("SaaS Plans & Stripe Webhook Signature", () => {
  it("resolves known plans and falls back to starter", () => {
    expect(getPlanDefinition("pro").limits).toEqual(SAAS_PLANS.pro.limits);
    expect(getPlanDefinition("enterprise").limits).toEqual(SAAS_PLANS.enterprise.limits);
    expect(getPlanDefinition("unknown").id).toBe("starter");
  });

  it("verifies valid Stripe HMAC-SHA256 webhook signatures and rejects invalid ones", () => {
    const secret = "whsec_test_secret_123";
    const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
    const ts = Math.floor(Date.now() / 1000);
    const sig = crypto
      .createHmac("sha256", secret)
      .update(`${ts}.${body}`, "utf8")
      .digest("hex");

    expect(verifyStripeWebhookSignature(body, `t=${ts},v1=${sig}`, secret)).toBe(true);
    expect(verifyStripeWebhookSignature(body, `t=${ts},v1=deadbeef`, secret)).toBe(false);
    expect(verifyStripeWebhookSignature(body, null, secret)).toBe(false);
  });
});
