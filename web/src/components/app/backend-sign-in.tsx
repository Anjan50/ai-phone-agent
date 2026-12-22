"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signInToBackend } from "@/lib/backend";

/** Shown where real data needs the backend's password. Goes away once /login signs in to the backend itself. */
export function BackendSignIn() {
  const client = useQueryClient();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return setError("Enter the password.");
    setBusy(true);
    const problem = await signInToBackend(password);
    setError(problem);
    if (!problem) await client.resetQueries({ predicate: (q) => q.state.status === "error" });
    setBusy(false);
  };

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-md rounded-2xl border bg-card p-6 shadow-soft">
      <h2 className="font-semibold">Sign in to see real messages</h2>
      <p className="mt-1 text-sm text-muted-foreground">This screen shows what callers actually said, so it needs the phone agent&apos;s dashboard password.</p>
      <label htmlFor="backend-password" className="mt-5 block text-sm font-medium">Dashboard password</label>
      <div className="mt-1.5 flex gap-2">
        <Input id="backend-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error || undefined} aria-describedby={error ? "backend-password-e" : undefined} />
        <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </div>
      {error && <p id="backend-password-e" role="alert" className="mt-2 text-sm font-medium text-destructive">{error}</p>}
    </form>
  );
}
