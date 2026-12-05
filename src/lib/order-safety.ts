export type ServerSavedCheckout = {
  reference: string;
  paymentLink: string;
};

/** Payment is available only from a server-confirmed durable order save. */
export function canProceedToPayment(saved: ServerSavedCheckout | null): boolean {
  return Boolean(saved?.reference && saved.paymentLink);
}

export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}
