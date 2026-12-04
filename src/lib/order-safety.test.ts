import { describe, expect, it } from "vitest";
import { canProceedToPayment, createOrderReference } from "./order-safety";

describe("draft order safety", () => {
  it("blocks payment without a saved order", () => {
    expect(canProceedToPayment(null, "https://pay.ziina.com/anjezha.ai/9urLJeWDX?source=app")).toBe(false);
  });
  it("blocks payment when a link is missing", () => {
    expect(canProceedToPayment("ANJ-test", "")).toBe(false);
  });
  it("cannot treat a client reference as a saved order", () => {
    expect(canProceedToPayment(createOrderReference(), "https://pay.ziina.com/anjezha.ai/9urLJeWDX?source=app")).toBe(false);
  });
  it("creates distinct UUID order references", () => {
    const references = Array.from({ length: 100 }, createOrderReference);
    expect(new Set(references).size).toBe(100);
    for (const reference of references) {
      expect(reference).toMatch(/^ANJ-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });
});