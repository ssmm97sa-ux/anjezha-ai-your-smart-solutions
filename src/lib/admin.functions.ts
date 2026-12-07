import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type AdminContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
};

async function assertAdmin(context: AdminContext) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || data !== true) throw new Error("Forbidden");
}

export type AdminDashboardData = {
  orders: Tables<"orders">[];
  customers: Tables<"customers">[];
  payments: Tables<"payment_records">[];
  attachments: Tables<"order_attachments">[];
  revenue: { total_aed: number; current_month_aed: number; verified_payments: number };
};

export const getAdminDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminDashboardData> => {
    await assertAdmin(context);
    const [orders, customers, payments, attachments, revenue] = await Promise.all([
      context.supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(250),
      context.supabase.from("customers").select("*").order("created_at", { ascending: false }).limit(250),
      context.supabase.from("payment_records").select("*").order("created_at", { ascending: false }).limit(250),
      context.supabase.from("order_attachments").select("*").order("created_at", { ascending: false }).limit(250),
      context.supabase.rpc("admin_revenue_stats"),
    ]);
    const failure = [orders, customers, payments, attachments, revenue].find((result) => result.error);
    if (failure?.error) throw new Error("Could not load administration data");
    const stats = revenue.data?.[0];
    return {
      orders: orders.data ?? [],
      customers: customers.data ?? [],
      payments: payments.data ?? [],
      attachments: attachments.data ?? [],
      revenue: {
        total_aed: Number(stats?.total_aed ?? 0),
        current_month_aed: Number(stats?.current_month_aed ?? 0),
        verified_payments: Number(stats?.verified_payments ?? 0),
      },
    };
  });

export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ orderId: z.string().uuid(), status: z.enum(["new", "in_progress", "completed", "cancelled"]) }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("orders").update({ status: data.status }).eq("id", data.orderId);
    if (error) throw new Error("Could not update the order");
    return { ok: true };
  });

export const updateCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    customerId: z.string().uuid(),
    fullName: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    phone: z.string().trim().min(5).max(40),
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("customers").update({
      full_name: data.fullName,
      email: data.email,
      phone: data.phone,
    }).eq("id", data.customerId);
    if (error) throw new Error("Could not update the customer");
    return { ok: true };
  });

export const reconcilePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    orderId: z.string().uuid(),
    status: z.enum(["pending", "verified", "failed"]),
    providerReference: z.string().trim().max(200).optional(),
    note: z.string().trim().max(1000).optional(),
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.status === "verified" && !data.providerReference) throw new Error("Ziina reference required");
    const verified = data.status === "verified";
    const { error } = await context.supabase.from("payment_records").update({
      status: data.status,
      provider_reference: data.providerReference || null,
      note: data.note || null,
      verification_source: verified ? "manual_reconciliation" : null,
      verified_by: verified ? context.userId : null,
      verified_at: verified ? new Date().toISOString() : null,
    }).eq("order_id", data.orderId);
    if (error) throw new Error("Could not reconcile the payment");
    return { ok: true };
  });

export const getAttachmentDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ orderId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: attachment, error } = await context.supabase
      .from("order_attachments").select("storage_path, original_name").eq("order_id", data.orderId).single();
    if (error) throw new Error("Attachment not found");
    const { data: signed, error: signedError } = await context.supabase.storage
      .from("order-attachments").createSignedUrl(attachment.storage_path, 60);
    if (signedError) throw new Error("Could not create a private download link");
    return { url: signed.signedUrl, name: attachment.original_name };
  });

export const retryOrderNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ orderId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { notifyOrder } = await import("@/lib/order-notify.server");
    return { status: await notifyOrder(data.orderId) };
  });
