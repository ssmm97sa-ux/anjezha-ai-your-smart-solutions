import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getPaymentLink, getService } from "@/lib/services";

const checkoutSchema = z.object({
  idempotencyKey: z.string().uuid(),
  serviceId: z.string(),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().min(5).max(40),
  details: z.string().trim().min(1).max(10000),
});

const allowedMimeTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type CheckoutResult = {
  reference: string;
  paymentLink: string;
  attachmentStatus: "none" | "stored";
};

export const submitOrder = createServerFn({ method: "POST" })
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error("Invalid checkout data");
    return data;
  })
  .handler(async ({ data }): Promise<CheckoutResult> => {
    const input = checkoutSchema.parse({
      idempotencyKey: data.get("idempotencyKey"),
      serviceId: data.get("serviceId"),
      name: data.get("name"),
      email: data.get("email"),
      phone: data.get("phone"),
      details: data.get("details"),
    });
    const service = getService(input.serviceId);
    if (!service) throw new Error("Unknown service");

    const possibleFile = data.get("attachment");
    const file = possibleFile instanceof File && possibleFile.size > 0 ? possibleFile : null;
    if (file && (file.size > 10 * 1024 * 1024 || !allowedMimeTypes.has(file.type))) {
      throw new Error("Unsupported attachment");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing, error: existingError } = await supabaseAdmin
      .from("orders")
      .select("id, reference, service_id, attachment_status")
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle();
    if (existingError) throw new Error("Could not check the saved order");

    let orderId: string;
    let reference: string;
    let attachmentStatus: "none" | "pending" | "stored" = file ? "pending" : "none";

    if (existing) {
      if (existing.service_id !== service.id) throw new Error("Checkout key already used");
      orderId = existing.id;
      reference = existing.reference;
      attachmentStatus = existing.attachment_status as "none" | "pending" | "stored";
      if (attachmentStatus === "pending" && !file) throw new Error("Attachment still required");
    } else {
      const { data: customer, error: customerError } = await supabaseAdmin
        .from("customers")
        .upsert(
          { email: input.email, full_name: input.name, phone: input.phone },
          { onConflict: "email" },
        )
        .select("id")
        .single();
      if (customerError) throw new Error("Could not save the customer");

      const { data: order, error: orderError } = await supabaseAdmin
        .from("orders")
        .insert({
          idempotency_key: input.idempotencyKey,
          customer_id: customer.id,
          service_id: service.id,
          service_title: service.title,
          price_aed: service.price,
          details: input.details,
          attachment_status: attachmentStatus,
        })
        .select("id, reference")
        .single();
      if (orderError) throw new Error("Could not save the order");
      orderId = order.id;
      reference = order.reference;
    }

    const { error: paymentError } = await supabaseAdmin.from("payment_records").upsert(
      { order_id: orderId, amount_aed: service.price, currency: "AED", provider: "ziina" },
      { onConflict: "order_id", ignoreDuplicates: true },
    );
    if (paymentError) throw new Error("Could not prepare the payment record");

    if (file && attachmentStatus !== "stored") {
      const storagePath = `${orderId}/${crypto.randomUUID()}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from("order-attachments")
        .upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) throw new Error("Could not store the attachment");

      const { error: metadataError } = await supabaseAdmin.from("order_attachments").insert({
        order_id: orderId,
        storage_path: storagePath,
        original_name: file.name.slice(0, 255) || "attachment",
        mime_type: file.type,
        size_bytes: file.size,
      });
      if (metadataError) throw new Error("Could not record the attachment");

      const { error: statusError } = await supabaseAdmin
        .from("orders")
        .update({ attachment_status: "stored" })
        .eq("id", orderId);
      if (statusError) throw new Error("Could not confirm the attachment");
      attachmentStatus = "stored";
    }

    if (attachmentStatus === "pending") throw new Error("Attachment is not confirmed");

    // Email failure never blocks the saved order; status is recorded for retry.
    const { data: notice } = await supabaseAdmin.from("orders").select("notification_status").eq("id", orderId).single();
    if (notice?.notification_status !== "sent") {
      const { notifyOrder } = await import("@/lib/order-notify.server");
      await notifyOrder(orderId);
    }

    return {
      reference,
      paymentLink: getPaymentLink(service),
      attachmentStatus: attachmentStatus === "stored" ? "stored" : "none",
    };
  });
