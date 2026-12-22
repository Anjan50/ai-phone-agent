"use client";

import { CircleAlert, Eye, EyeOff, MailCheck } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLockup } from "@/components/app/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn } from "@/lib/api";

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Sign in, sign up and "forgot password" in one card. All three submit to stubs in src/lib/api.ts. */
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [view, setView] = useState<"form" | "forgot" | "sent">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [business, setBusiness] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const signup = mode === "signup";

  const errors = {
    business: signup && !business.trim() ? "Enter your business name." : null,
    email: !email.trim() ? "Enter your email address." : !emailOk(email) ? "That doesn't look like an email address. Check for typos." : null,
    password: view !== "form" ? null : !password ? "Enter your password." : signup && password.length < 8 ? "Use at least 8 characters." : null,
  };
  const show = (e: string | null) => (tried ? e : null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setFailed(false);
    if (view === "forgot") {
      if (errors.email) return;
      setView("sent");
      return;
    }
    if (errors.business || errors.email || errors.password) return;
    setBusy(true);
    try {
      await signIn(email, password);
      router.push("/dashboard");
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const sso = (name: string) => (
    <Button key={name} type="button" variant="outline" className="h-10 w-full bg-card" onClick={() => router.push("/dashboard")}>
      Continue with {name}
    </Button>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }} className="w-full max-w-sm">
      <Link href="/" className="inline-block rounded-lg" aria-label="Home"><BrandLockup /></Link>

      {view === "sent" ? (
        <div className="mt-10">
          <MailCheck className="size-8 text-ok" aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">Check your email</h1>
          <p className="mt-2 text-muted-foreground">If an account exists for {email}, a link to reset your password is on its way.</p>
          <Button variant="outline" className="mt-6 h-10" onClick={() => { setView("form"); setTried(false); }}>Back to sign in</Button>
        </div>
      ) : (
        <>
          <h1 className="mt-10 text-2xl font-semibold tracking-tight">
            {view === "forgot" ? "Reset your password" : signup ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-1.5 text-muted-foreground">
            {view === "forgot" ? "Enter your email and we'll send you a reset link." : signup ? "Set up takes about fifteen minutes." : "Sign in to see what your phone has been doing."}
          </p>

          {failed && (
            <p role="alert" className="mt-5 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-ink">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              That email and password don&apos;t match. Try again, or reset your password.
            </p>
          )}

          <form onSubmit={submit} noValidate className="mt-6 space-y-4">
            {signup && view === "form" && (
              <div className="space-y-1.5">
                <label htmlFor="business" className="text-sm font-medium">Business name</label>
                <Input id="business" value={business} onChange={(e) => setBusiness(e.target.value)} autoComplete="organization" aria-invalid={!!show(errors.business) || undefined} aria-describedby="business-e" className="h-10" />
                {show(errors.business) && <p id="business-e" className="text-xs font-medium text-destructive">{errors.business}</p>}
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium">Email</label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={!!show(errors.email) || undefined} aria-describedby="email-e" className="h-10" />
              {show(errors.email) && <p id="email-e" className="text-xs font-medium text-destructive">{errors.email}</p>}
            </div>
            {view === "form" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="text-sm font-medium">Password</label>
                  {!signup && (
                    <button type="button" onClick={() => { setView("forgot"); setTried(false); setFailed(false); }} className="rounded text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Input id="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={signup ? "new-password" : "current-password"} aria-invalid={!!show(errors.password) || undefined} aria-describedby="password-e" className="h-10 pr-10" />
                  <button type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword} className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                    {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                    <span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>
                  </button>
                </div>
                {show(errors.password) && <p id="password-e" className="text-xs font-medium text-destructive">{errors.password}</p>}
              </div>
            )}
            <Button type="submit" className="h-10 w-full" disabled={busy}>
              {view === "forgot" ? "Send reset link" : busy ? (signup ? "Creating your account…" : "Signing in…") : signup ? "Create account" : "Sign in"}
            </Button>
          </form>

          {view === "forgot" ? (
            <button type="button" onClick={() => { setView("form"); setTried(false); }} className="mt-4 rounded text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              Back to sign in
            </button>
          ) : (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground" role="separator">
                <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
              </div>
              <div className="space-y-2">{["Google", "Apple", "Microsoft"].map(sso)}</div>
              <p className="mt-8 text-sm text-muted-foreground">
                {signup ? "Already have an account? " : "New here? "}
                <Link href={signup ? "/login" : "/signup"} className="font-medium text-primary underline-offset-4 hover:underline">
                  {signup ? "Sign in" : "Create an account"}
                </Link>
              </p>
            </>
          )}
        </>
      )}
    </motion.div>
  );
}
