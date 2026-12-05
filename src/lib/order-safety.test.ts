import { describe, expect, it } from "vitest";
import { canProceedToPayment, createIdempotencyKey } from "./order-safety";

const ziina19 = "https://pay.ziina.com/anjezha.ai/9urLJeWDX?source=app";

describe("secure checkout payment gate", () => {
  it("blocks payment without a server-confirmed saved order", () => {
    expect(canProceedToPayment(null)).toBe(false);
  });
  it("blocks payment when the exact service link is missing", () => {
    expect(canProceedToPayment({ reference: "ANJ-SAVED", paymentLink: "" })).toBe(false);
  });
  it("allows payment only with a saved reference and configured link", () => {
    expect(canProceedToPayment({ reference: "ANJ-SAVED", paymentLink: ziina19 })).toBe(true);
  });
  it("creates distinct UUID idempotency keys", () => {
    const keys = Array.from({ length: 100 }, createIdempotencyKey);
    expect(new Set(keys).size).toBe(100);
    for (const key of keys) expect(key).toMatch(/^[0-9a-f-]{36}$/);
  });
});
