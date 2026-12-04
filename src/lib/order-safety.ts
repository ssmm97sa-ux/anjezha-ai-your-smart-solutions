/** No durable order service is connected in this draft. Fail closed. */
export const orderSavingAvailable = false;

export function createOrderReference(): string {
  return `ANJ-${crypto.randomUUID()}`;
}

export function canProceedToPayment(
  savedOrderId: string | null,
  paymentLink: string,
): boolean {
  return orderSavingAvailable && Boolean(savedOrderId) && Boolean(paymentLink);
}