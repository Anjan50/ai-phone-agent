"use client";

import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** A button for something that can't be undone. Asks first, and says exactly what will happen. */
export function ConfirmButton({ icon: Icon, label, title, body, action, onConfirm, busy, className }: {
  icon: LucideIcon; label: string; title: string; body: string; action: string; onConfirm: () => void; busy?: boolean; className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={busy} className={className}><Icon aria-hidden /> {label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Keep it</Button></DialogClose>
          <Button variant="destructive" onClick={() => { setOpen(false); onConfirm(); }}>{action}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
