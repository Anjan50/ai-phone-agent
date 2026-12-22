"use client";

import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandLockup } from "@/components/app/brand-mark";
import { DemoButton } from "@/components/app/demo-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useHydrated } from "@/hooks/use-browser";
import { signedIn } from "@/hooks/use-session";
import { checkLink, choosePassword, signIn } from "@/lib/backend";

const linkStyle = "rounded font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";
const MIN_PASSWORD = 10; // same as app/accounts.py

function Card({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }} className="w-full max-w-sm">
      <Link href="/" className="inline-block rounded-lg" aria-label="Home"><BrandLockup /></Link>
      <h1 className="mt-10 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-muted-foreground">{intro}</p>
      {children}
    </motion.div>
  );
}

function Problem({ children }: { children: string }) {
  return (
    <p role="alert" className="mt-5 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-ink">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {children}
    </p>
  );
}

function PasswordField({ label, value, onChange, isNew, error }: { label: string; value: string; onChange: (v: string) => void; isNew?: boolean; error: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1.5">
      <label htmlFor="password" className="text-sm font-medium">{label}</label>
      <div className="relative">
        <Input id="password" name="password" type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} autoComplete={isNew ? "new-password" : "current-password"} aria-invalid={!!error || undefined} aria-describedby={error ? "password-e" : undefined} className="h-10 pr-10" />
        <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown} className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          <span className="sr-only">{shown ? "Hide password" : "Show password"}</span>
        </button>
      </div>
      {error && <p id="password-e" className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

export function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const emailError = tried && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "Enter your email address, such as ana@example.com." : "";
  const passwordError = tried && !password ? "Enter your password." : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setProblem("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !password) return;
    setBusy(true);
    const { error } = await signIn(email, password);
    if (!error) return signedIn();
    setProblem(error);
    setBusy(false);
  };

  return (
    <Card title="Welcome back" intro="Sign in to see what your phone has been doing.">
      {problem && <Problem>{problem}</Problem>}
      <form method="post" onSubmit={submit} noValidate className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">Email</label>
          <Input id="email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" aria-invalid={!!emailError || undefined} aria-describedby={emailError ? "email-e" : undefined} className="h-10" />
          {emailError && <p id="email-e" className="text-xs font-medium text-destructive">{emailError}</p>}
        </div>
        <PasswordField label="Password" value={password} onChange={setPassword} error={passwordError} />
        <Button type="submit" className="h-10 w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <details className="mt-4 text-sm">
        <summary className={`${linkStyle} w-fit cursor-pointer`}>Forgot password?</summary>
        <p className="mt-2 text-muted-foreground">Ask the person who set up your account for a new password link. It lets you choose a new one.</p>
      </details>
      <p className="mt-8 text-sm text-muted-foreground">New here? <Link href="/signup" className={linkStyle}>See how to get started</Link></p>
    </Card>
  );
}

/** Accounts are made by hand, because each one needs a phone line connected first. */
export function GetStarted() {
  return (
    <Card title="Let's connect your phone" intro="We set up each business by hand, so your assistant knows your hours, prices and rules before it takes a call.">
      <ol className="mt-6 list-decimal space-y-2 pl-5 text-sm">
        <li>We set up your business and your phone line with you.</li>
        <li>You get a private link to choose your password.</li>
        <li>You sign in and see what your callers need.</li>
      </ol>
      <DemoButton className="mt-8 h-10 w-full">Try the demo first</DemoButton>
      <p className="mt-8 text-sm text-muted-foreground">Already have an account? <Link href="/login" className={linkStyle}>Sign in</Link></p>
    </Card>
  );
}

/** Opened from a one-time link. The token is after "#", so it is never sent to a server by the browser itself. */
export function SetPasswordForm() {
  const hydrated = useHydrated();
  const [link, setLink] = useState<{ email?: string; error: string } | null>(null);
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    let current = true;
    void checkLink(window.location.hash.slice(1)).then((answer) => { if (current) setLink(answer); });
    return () => { current = false; };
  }, [hydrated]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setProblem(`Use at least ${MIN_PASSWORD} characters.`);
    setBusy(true);
    const { error } = await choosePassword(window.location.hash.slice(1), password);
    if (!error) return signedIn();
    setProblem(error);
    setBusy(false);
  };

  if (!link) return <div role="status" className="w-full max-w-sm space-y-3"><Skeleton className="h-8 w-48" /><Skeleton className="h-24 w-full" /><span className="sr-only">Checking your link</span></div>;
  if (link.error) {
    return (
      <Card title="This link didn't open" intro={link.error}>
        <Button asChild variant="outline" className="mt-6 h-10"><Link href="/login">Go to sign in</Link></Button>
      </Card>
    );
  }
  return (
    <Card title="Choose your password" intro={`For ${link.email}. Use at least ${MIN_PASSWORD} characters. A few unrelated words work well.`}>
      <form method="post" onSubmit={submit} noValidate className="mt-6 space-y-4">
        <input type="text" name="username" autoComplete="username" value={link.email} readOnly hidden />
        <PasswordField label="New password" value={password} onChange={setPassword} isNew error={problem} />
        <Button type="submit" className="h-10 w-full" disabled={busy}>{busy ? "Saving…" : "Save password and sign in"}</Button>
      </form>
    </Card>
  );
}
