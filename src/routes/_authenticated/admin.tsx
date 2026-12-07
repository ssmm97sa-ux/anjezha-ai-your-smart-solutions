import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, LogOut, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { allServices } from "@/lib/services";
import {
  getAdminDashboard, getAttachmentDownload, reconcilePayment, retryOrderNotification, updateCustomer, updateOrderStatus,
} from "@/lib/admin.functions";
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [
    { title: "لوحة إدارة الطلبات | أنجزها AI" },
    { name: "description", content: "إدارة طلبات وعملاء أنجزها AI والتحقق اليدوي من مدفوعات Ziina." },
    { property: "og:title", content: "لوحة إدارة الطلبات | أنجزها AI" },
    { property: "og:description", content: "منطقة خاصة بالإدارة لإدارة الطلبات والعملاء والمدفوعات الموثّقة." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: AdminDashboard,
});

const orderStatuses = [
  ["new", "جديد"], ["in_progress", "قيد التنفيذ"], ["completed", "مكتمل"], ["cancelled", "ملغي"],
] as const;
const paymentStatuses = [["pending", "بانتظار التحقق"], ["verified", "موثّقة"], ["failed", "فاشلة"]] as const;
const money = new Intl.NumberFormat("ar-AE", { style: "currency", currency: "AED", maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("ar-AE", { dateStyle: "medium", timeStyle: "short" });

function csvCell(value: unknown) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function AdminDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchDashboard = useServerFn(getAdminDashboard);
  const changeOrderStatus = useServerFn(updateOrderStatus);
  const retryNotice = useServerFn(retryOrderNotification);
  const saveCustomer = useServerFn(updateCustomer);
  const savePayment = useServerFn(reconcilePayment);
  const downloadAttachment = useServerFn(getAttachmentDownload);
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["admin-dashboard"], queryFn: () => fetchDashboard(), retry: false,
  });
  const [tab, setTab] = useState<"orders" | "customers">("orders");
  const [search, setSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [serviceId, setServiceId] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [editingCustomer, setEditingCustomer] = useState<string | null>(null);
  const [customerDraft, setCustomerDraft] = useState({ fullName: "", email: "", phone: "" });
  const [paymentOrder, setPaymentOrder] = useState<string | null>(null);
  const [paymentDraft, setPaymentDraft] = useState({ status: "pending", providerReference: "", note: "" });

  const customers = useMemo(() => new Map((data?.customers ?? []).map((customer) => [customer.id, customer])), [data]);
  const payments = useMemo(() => new Map((data?.payments ?? []).map((payment) => [payment.order_id, payment])), [data]);
  const attachments = useMemo(() => new Set((data?.attachments ?? []).map((attachment) => attachment.order_id)), [data]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.orders ?? []).filter((order) => {
      const customer = customers.get(order.customer_id);
      const payment = payments.get(order.id);
      const haystack = [order.reference, order.service_title, order.details, customer?.full_name, customer?.email, customer?.phone].join(" ").toLowerCase();
      return (!term || haystack.includes(term))
        && (orderStatus === "all" || order.status === orderStatus)
        && (paymentStatus === "all" || payment?.status === paymentStatus)
        && (serviceId === "all" || order.service_id === serviceId);
    });
  }, [data, customers, payments, search, orderStatus, paymentStatus, serviceId]);

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.customers ?? []).filter((customer) => !term || [customer.full_name, customer.email, customer.phone].join(" ").toLowerCase().includes(term));
  }, [data, search]);

  async function run(id: string, action: () => Promise<unknown>, success: string) {
    setBusyId(id); setNotice("");
    try { await action(); await refetch(); setNotice(success); }
    catch { setNotice("تعذّر تنفيذ العملية. لم يتم تأكيد أي تغيير."); }
    finally { setBusyId(""); }
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", search: { redirect: "/admin" }, replace: true });
  }

  function exportCsv() {
    const headings = ["المرجع", "العميل", "البريد", "الهاتف", "الخدمة", "السعر AED", "حالة الطلب", "حالة الدفع", "مرجع Ziina", "التفاصيل", "التاريخ"];
    const rows = filteredOrders.map((order) => {
      const customer = customers.get(order.customer_id);
      const payment = payments.get(order.id);
      return [order.reference, customer?.full_name, customer?.email, customer?.phone, order.service_title, order.price_aed, order.status, payment?.status, payment?.provider_reference, order.details, order.created_at];
    });
    const csv = "\ufeff" + [headings, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `anjezha-orders-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click();
    URL.revokeObjectURL(url);
  }

  function beginPayment(order: Tables<"orders">) {
    const payment = payments.get(order.id);
    setPaymentOrder(paymentOrder === order.id ? null : order.id);
    setPaymentDraft({ status: payment?.status ?? "pending", providerReference: payment?.provider_reference ?? "", note: payment?.note ?? "" });
  }

  if (isLoading) return <div className="mx-auto max-w-6xl px-5 py-20">جارٍ تحميل بيانات الإدارة الآمنة...</div>;
  if (error || !data) return <div className="mx-auto max-w-3xl px-5 py-20"><h1 className="text-2xl font-bold">لا تملك صلاحية عرض لوحة الإدارة</h1><p className="mt-3 text-muted-foreground">يجب تسجيل الدخول بحساب يحمل دور المدير. لم يتم عرض أي بيانات خاصة.</p><Button onClick={signOut} variant="outline" className="mt-6">العودة لتسجيل الدخول</Button></div>;

  return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-5 sm:py-10">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><span className="text-sm font-semibold text-accent">منطقة خاصة</span><h1 className="mt-1 text-3xl font-bold">لوحة إدارة أنجزها</h1><p className="mt-2 text-sm text-muted-foreground">أحدث ٢٥٠ سجلاً كحد أقصى لكل قائمة. الإيراد يشمل المدفوعات الموثّقة يدوياً فقط.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void refetch()} disabled={isRefetching}><RefreshCw className={isRefetching ? "animate-spin" : ""} /> تحديث</Button><Button variant="outline" onClick={signOut}><LogOut /> خروج</Button></div>
    </div>

    <div className="mt-7 grid gap-4 sm:grid-cols-3">
      <div className="surface-card rounded-2xl p-5"><p className="text-sm text-muted-foreground">إجمالي الإيراد الموثّق</p><p className="mt-2 text-2xl font-bold">{money.format(data.revenue.total_aed)}</p></div>
      <div className="surface-card rounded-2xl p-5"><p className="text-sm text-muted-foreground">إيراد الشهر الحالي</p><p className="mt-2 text-2xl font-bold">{money.format(data.revenue.current_month_aed)}</p></div>
      <div className="surface-card rounded-2xl p-5"><p className="text-sm text-muted-foreground">المدفوعات الموثّقة</p><p className="mt-2 text-2xl font-bold">{data.revenue.verified_payments}</p></div>
    </div>

    <div className="mt-7 flex flex-wrap items-center gap-2">
      <Button variant={tab === "orders" ? "default" : "outline"} onClick={() => setTab("orders")}>الطلبات ({data.orders.length})</Button>
      <Button variant={tab === "customers" ? "default" : "outline"} onClick={() => setTab("customers")}>العملاء ({data.customers.length})</Button>
    </div>

    <div className="mt-4 rounded-2xl border border-border bg-card p-4">
      <label className="relative block"><span className="sr-only">بحث</span><Search className="absolute right-3 top-3.5 h-4 w-4 text-muted-foreground" /><input value={search} onChange={(e) => setSearch(e.target.value)} className="field-input pr-10" placeholder="ابحث بالمرجع أو الاسم أو البريد أو الهاتف أو الخدمة" /></label>
      {tab === "orders" && <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <select aria-label="تصفية حالة الطلب" className="field-input" value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}><option value="all">كل حالات الطلب</option>{orderStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <select aria-label="تصفية حالة الدفع" className="field-input" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}><option value="all">كل حالات الدفع</option>{paymentStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <select aria-label="تصفية الخدمة" className="field-input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="all">كل الخدمات</option>{allServices.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}</select>
      </div>}
    </div>
    {notice && <p role="status" className="mt-4 rounded-xl bg-secondary p-4 text-sm">{notice}</p>}

    {tab === "orders" && <>
      <div className="mt-4 flex justify-between gap-3"><p className="text-sm text-muted-foreground">النتائج: {filteredOrders.length}</p><Button variant="outline" onClick={exportCsv} disabled={!filteredOrders.length}><Download /> تصدير CSV</Button></div>
      <div className="mt-4 space-y-4">{filteredOrders.map((order) => {
        const customer = customers.get(order.customer_id);
        const payment = payments.get(order.id);
        return <article key={order.id} className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="font-mono text-sm font-bold" dir="ltr">{order.reference}</p><h2 className="mt-2 text-lg font-bold">{order.service_title}</h2><p className="mt-1 text-sm text-muted-foreground">{customer?.full_name} · <span dir="ltr">{customer?.phone}</span> · <span dir="ltr">{customer?.email}</span></p></div>
            <div className="text-left"><p className="text-xl font-bold">{money.format(order.price_aed)}</p><p className="mt-1 text-xs text-muted-foreground">{date.format(new Date(order.created_at))}</p></div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="flex flex-wrap items-center gap-2 text-xs" data-testid={`notice-${order.reference}`}><span className={order.notification_status === "sent" ? "rounded-full bg-secondary px-2 py-1 text-accent" : "rounded-full bg-destructive/10 px-2 py-1 text-destructive"}>إشعار البريد: {order.notification_status === "sent" ? "تم الإرسال" : order.notification_status === "failed" ? "فشل" : "قيد الانتظار"} ({order.notification_attempts})</span>{order.notification_status !== "sent" && <button type="button" className="rounded-full border px-3 py-1 font-semibold" disabled={busyId === order.id} onClick={() => void run(order.id, async () => { const r = await retryNotice({ data: { orderId: order.id } }); if (r.status !== "sent") throw new Error("failed"); }, "تم إرسال الإشعار.")}>إعادة إرسال الإشعار</button>}</div>
            <label className="text-xs text-muted-foreground">حالة الطلب<select aria-label={`حالة الطلب ${order.reference}`} className="field-input mt-1 text-sm text-foreground" value={order.status} disabled={busyId === order.id} onChange={(e) => void run(order.id, () => changeOrderStatus({ data: { orderId: order.id, status: e.target.value as Tables<"orders">["status"] } }), "تم تحديث حالة الطلب.")}>{orderStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="rounded-xl bg-secondary p-3 text-sm"><span className="block text-xs text-muted-foreground">حالة الدفع</span><strong>{paymentStatuses.find(([value]) => value === payment?.status)?.[1] ?? "بانتظار التحقق"}</strong>{payment?.provider_reference && <span className="mt-1 block break-all text-xs" dir="ltr">{payment.provider_reference}</span>}</div>
            <div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={() => beginPayment(order)}>مطابقة الدفع</Button>{attachments.has(order.id) && <Button variant="outline" disabled={busyId === `file-${order.id}`} onClick={() => void run(`file-${order.id}`, async () => { const result = await downloadAttachment({ data: { orderId: order.id } }); const anchor = document.createElement("a"); anchor.href = result.url; anchor.target = "_blank"; anchor.rel = "noopener noreferrer"; anchor.click(); }, "تم إنشاء رابط خاص صالح لمدة دقيقة.")}><Download /> المرفق</Button>}</div>
          </div>
          <details className="mt-4 rounded-xl bg-secondary/60 p-3 text-sm"><summary className="cursor-pointer font-semibold">تفاصيل الطلب</summary><p className="mt-3 whitespace-pre-wrap leading-7">{order.details}</p></details>
          {paymentOrder === order.id && <form className="mt-4 rounded-xl border border-border p-4" onSubmit={(e) => { e.preventDefault(); void run(order.id, () => savePayment({ data: { orderId: order.id, status: paymentDraft.status as "pending" | "verified" | "failed", providerReference: paymentDraft.providerReference || undefined, note: paymentDraft.note || undefined } }), "تم حفظ مطابقة الدفع وتحديث الإيراد الموثّق."); }}>
            <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">حالة الدفع<select className="field-input mt-1" value={paymentDraft.status} onChange={(e) => setPaymentDraft({ ...paymentDraft, status: e.target.value })}>{paymentStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="text-sm">مرجع عملية Ziina<input className="field-input mt-1" dir="ltr" value={paymentDraft.providerReference} onChange={(e) => setPaymentDraft({ ...paymentDraft, providerReference: e.target.value })} placeholder="رقم العملية من لوحة Ziina" /></label></div>
            <label className="mt-3 block text-sm">ملاحظة داخلية<textarea className="field-input mt-1" rows={2} value={paymentDraft.note} onChange={(e) => setPaymentDraft({ ...paymentDraft, note: e.target.value })} /></label>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">لا تختر «موثّقة» إلا بعد مطابقة المبلغ والمرجع داخل حساب Ziina. الزيارة إلى رابط الدفع وحدها ليست إثباتاً.</p><Button disabled={busyId === order.id} className="mt-3">حفظ المطابقة</Button>
          </form>}
        </article>;
      })}{!filteredOrders.length && <p className="rounded-xl bg-secondary p-8 text-center text-muted-foreground">لا توجد طلبات مطابقة.</p>}</div>
    </>}

    {tab === "customers" && <div className="mt-5 space-y-4">{filteredCustomers.map((customer) => {
      const customerOrders = data.orders.filter((order) => order.customer_id === customer.id);
      const editing = editingCustomer === customer.id;
      return <article key={customer.id} className="rounded-2xl border border-border bg-card p-5">
        {editing ? <form onSubmit={(e) => { e.preventDefault(); void run(customer.id, async () => { await saveCustomer({ data: { customerId: customer.id, ...customerDraft } }); setEditingCustomer(null); }, "تم تحديث بيانات العميل."); }}><div className="grid gap-3 sm:grid-cols-3"><input aria-label="اسم العميل" className="field-input" value={customerDraft.fullName} onChange={(e) => setCustomerDraft({ ...customerDraft, fullName: e.target.value })} required /><input aria-label="بريد العميل" className="field-input" dir="ltr" type="email" value={customerDraft.email} onChange={(e) => setCustomerDraft({ ...customerDraft, email: e.target.value })} required /><input aria-label="هاتف العميل" className="field-input" dir="ltr" value={customerDraft.phone} onChange={(e) => setCustomerDraft({ ...customerDraft, phone: e.target.value })} required /></div><div className="mt-3 flex gap-2"><Button disabled={busyId === customer.id}>حفظ</Button><Button type="button" variant="outline" onClick={() => setEditingCustomer(null)}>إلغاء</Button></div></form> : <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{customer.full_name}</h2><p className="mt-1 text-sm text-muted-foreground"><span dir="ltr">{customer.email}</span> · <span dir="ltr">{customer.phone}</span></p><p className="mt-2 text-xs text-muted-foreground">{customerOrders.length} طلبات · انضم {date.format(new Date(customer.created_at))}</p></div><Button variant="outline" onClick={() => { setEditingCustomer(customer.id); setCustomerDraft({ fullName: customer.full_name, email: customer.email, phone: customer.phone }); }}>تعديل البيانات</Button></div>}
      </article>;
    })}{!filteredCustomers.length && <p className="rounded-xl bg-secondary p-8 text-center text-muted-foreground">لا يوجد عملاء مطابقون.</p>}</div>}
  </div>;
}
