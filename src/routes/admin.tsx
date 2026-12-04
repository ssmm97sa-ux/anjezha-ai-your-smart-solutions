import { createFileRoute } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [
    { title: "الإدارة غير متاحة | أنجزها AI" },
    { name: "description", content: "إدارة أنجزها AI متوقفة إلى حين تفعيل تسجيل الدخول وحفظ الطلبات الآمن." },
    { property: "og:title", content: "الإدارة غير متاحة | أنجزها AI" },
    { property: "og:description", content: "لا تُعرض بيانات العملاء دون تسجيل دخول وصلاحيات موثّقة." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: AdminUnavailable,
});

function AdminUnavailable() {
  return <section className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
    <LockKeyhole aria-hidden="true" className="h-10 w-10 text-accent" />
    <h1 className="mt-5 text-3xl font-bold">لوحة الإدارة غير متاحة حالياً</h1>
    <p className="mt-4 max-w-xl leading-8 text-muted-foreground">لن تُعرض الطلبات أو بيانات العملاء أو الملفات قبل تفعيل تسجيل الدخول وصلاحيات الإدارة وحفظ الطلبات الآمن.</p>
    <p className="mt-3 max-w-xl leading-8 text-muted-foreground">لا توجد بيانات عملاء أو إحصاءات إيرادات معروضة، ولا يتم اعتبار أي دفعة ناجحة دون تحقق.</p>
  </section>;
}