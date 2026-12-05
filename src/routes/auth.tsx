import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

const FIRST_ADMIN_EMAIL = "ss.mm.97@hotmail.com";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search["redirect"] === "string" && search["redirect"].startsWith("/admin") ? search["redirect"] : "/admin",
  }),
  head: () => ({ meta: [
    { title: "دخول الإدارة | أنجزها AI" },
    { name: "description", content: "تسجيل دخول آمن لفريق إدارة أنجزها AI." },
    { property: "og:title", content: "دخول الإدارة | أنجزها AI" },
    { property: "og:description", content: "منطقة مخصصة للإدارة فقط." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "setup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage("تعذّر تسجيل الدخول. تحقق من البريد وكلمة المرور.");
      else await navigate({ to: redirect, replace: true });
    } else {
      const { data, error } = await supabase.auth.signUp({
        email: FIRST_ADMIN_EMAIL,
        password,
        options: { data: { display_name: displayName }, emailRedirectTo: window.location.origin },
      });
      if (error) setMessage("تعذّر إنشاء الحساب. إذا كان موجوداً، استخدم تسجيل الدخول.");
      else if (data.session) await navigate({ to: "/admin", replace: true });
      else setMessage("تم إنشاء الحساب. تحقق من بريدك لتأكيد الحساب ثم سجّل الدخول.");
    }
    setBusy(false);
  }

  return <section className="mx-auto max-w-md px-5 py-14 sm:py-20">
    <div className="surface-card rounded-3xl p-6 sm:p-8">
      <LockKeyhole className="h-9 w-9 text-accent" aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-bold">دخول الإدارة</h1>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">هذه المنطقة مخصصة للمدير المصرّح له فقط.</p>
      <div className="mt-6 grid grid-cols-2 rounded-xl bg-secondary p-1">
        <button type="button" onClick={() => { setMode("signin"); setMessage(""); }} className={`rounded-lg px-3 py-2 text-sm ${mode === "signin" ? "bg-card font-bold" : ""}`}>تسجيل الدخول</button>
        <button type="button" onClick={() => { setMode("setup"); setMessage(""); }} className={`rounded-lg px-3 py-2 text-sm ${mode === "setup" ? "bg-card font-bold" : ""}`}>إعداد المدير الأول</button>
      </div>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {mode === "setup" && <>
          <label className="block text-sm font-medium">الاسم<input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="field-input mt-2" autoComplete="name" /></label>
          <div className="rounded-xl bg-secondary p-3 text-sm" dir="ltr">{FIRST_ADMIN_EMAIL}</div>
        </>}
        {mode === "signin" && <label className="block text-sm font-medium">البريد الإلكتروني<input required type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className="field-input mt-2" autoComplete="email" /></label>}
        <label className="block text-sm font-medium">كلمة المرور<input required minLength={8} type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className="field-input mt-2" autoComplete={mode === "signin" ? "current-password" : "new-password"} /></label>
        <Button disabled={busy} className="w-full rounded-xl py-5">{busy ? "يرجى الانتظار..." : mode === "signin" ? "دخول لوحة الإدارة" : "إنشاء حساب المدير"}</Button>
        {message && <p role="alert" className="rounded-xl bg-secondary p-3 text-sm leading-7">{message}</p>}
      </form>
    </div>
  </section>;
}
