"use client";

import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useBusiness } from "@/components/app/business-context";
import { useDeleteCall } from "@/hooks/use-data";
import { reason } from "@/lib/backend";

export function DeleteCall({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { business } = useBusiness();
  const remove = useDeleteCall(business);
  return (
    <ConfirmButton
      icon={Trash2} label="Delete this call" title="Delete this call?" action="Delete call" busy={remove.isPending}
      body="The recording, transcript, summary and any message left on this call are deleted for good. A booking or order made on it stays."
      onConfirm={() => remove.mutate(id, {
        onSuccess: () => { onDeleted(); toast.success("Call deleted"); },
        onError: (e) => toast.error("Call not deleted", { description: reason(e) }),
      })}
    />
  );
}
