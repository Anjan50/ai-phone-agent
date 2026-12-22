"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** One block of a settings tab: a heading, its fields, and its own Save button. */
export function SettingsSection({ title, description, children, onSave, saving, dirty, invalid }: {
  title: string; description: string; children: React.ReactNode;
  onSave: () => void; saving: boolean; dirty: boolean; invalid: boolean;
}) {
  return (
    <form
      noValidate
      onSubmit={(e) => { e.preventDefault(); onSave(); }}
      className="rounded-2xl border bg-card shadow-soft"
    >
      <div className="border-b px-5 py-4 sm:px-6">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-5 px-5 py-5 sm:px-6">{children}</div>
      <div className="flex items-center justify-end gap-3 border-t px-5 py-3 sm:px-6">
        <p className="mr-auto text-xs text-muted-foreground" aria-live="polite">
          {invalid ? "Fix the highlighted fields to save." : dirty ? "You have unsaved changes." : "All changes saved."}
        </p>
        <Button type="submit" disabled={!dirty || saving}>{saving ? "Saving…" : "Save changes"}</Button>
      </div>
    </form>
  );
}

/** A labelled input with an optional hint and an inline error. */
export function Field({ label, hint, error, children, className }: {
  label: string; hint?: string; error?: string | null; className?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

/** A switch with its explanation beside it. */
export function ToggleRow({ label, description, checked, onChange, disabled }: {
  label: string; description: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <label htmlFor={id} className="block text-sm font-medium">{label}</label>
        <p id={`${id}-d`} className="mt-0.5 max-w-prose text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} aria-describedby={`${id}-d`} checked={checked} onCheckedChange={onChange} disabled={disabled} className="mt-0.5" />
    </div>
  );
}
