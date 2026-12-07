// Server-only: sends the owner an order notification through Resend and
// records the outcome on the order. Never throws, so orders stay saved.
const RECIPIENT = "ss.mm.97@hotmail.com";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function notifyOrder(orderId: string): Promise<"sent" | "failed"> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, reference, service_title, price_aed, details, attachment_status, notification_attempts, customers(full_name, email, phone)")
    .eq("id", orderId)
    .single();
  if (!order) return "failed";
  const c = (order as any).customers ?? {};
  let error: string | null = null;
  try {
    const key = process.env["RESEND_API_KEY"];
    if (!key) throw new Error("RESEND_API_KEY is not configured");
    const from = process.env["RESEND_FROM"] ?? "Anjezha AI <onboarding@resend.dev>";
    const rows: [string, string][] = [
      ["Reference", order.reference], ["Service", order.service_title], ["Price", `${order.price_aed} AED`],
      ["Name", c.full_name ?? ""], ["Email", c.email ?? ""], ["Phone", c.phone ?? ""],
      ["Attachment", order.attachment_status === "stored" ? "Stored privately" : "None"], ["Details", order.details],
    ];
    const html = `<h2>New order ${esc(order.reference)}</h2><table>${rows.map(([k, v]) => `<tr><td><b>${k}</b></td><td style="white-space:pre-wrap">${esc(String(v))}</td></tr>`).join("")}</table>`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `order-${order.id}-${order.notification_attempts}` },
      body: JSON.stringify({ from, to: [RECIPIENT], reply_to: c.email || undefined, subject: `طلب جديد ${order.reference} — ${order.service_title}`, html }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
  } catch (e) {
    error = e instanceof Error ? e.message : "Unknown error";
    console.error("Order notification failed", order.reference, error);
  }
  await supabaseAdmin.from("orders").update({
    notification_status: error ? "failed" : "sent",
    notification_attempts: order.notification_attempts + 1,
    notification_error: error,
    notification_sent_at: error ? null : new Date().toISOString(),
  }).eq("id", order.id);
  return error ? "failed" : "sent";
}
