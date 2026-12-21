"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, CheckCheck, Loader2, RefreshCw } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import type { ActionState } from "@/lib/types";
import { markAlertRead, markAllAlertsRead, refreshAlertsAction } from "./actions";

function useRun() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<ActionState>, quiet = false) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (!quiet) toast.success(res.message ?? "Concluído.");
        router.refresh();
      } else toast.error(res.message ?? "Não foi possível concluir.");
    });
  return { pending, run };
}

export function RefreshAlertsButton() {
  const { pending, run } = useRun();
  return (
    <button type="button" className={buttonClass({ variant: "outline" })} disabled={pending} onClick={() => run(refreshAlertsAction)}>
      {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Atualizar alertas
    </button>
  );
}

export function MarkAllReadButton({ disabled }: { disabled?: boolean }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className={buttonClass({ variant: "secondary" })} disabled={pending || disabled} onClick={() => run(markAllAlertsRead)}>
      {pending ? <Loader2 className="animate-spin" /> : <CheckCheck />} Marcar todas como lidas
    </button>
  );
}

export function MarkReadButton({ id }: { id: string }) {
  const { pending, run } = useRun();
  return (
    <button
      type="button"
      className={buttonClass({ variant: "ghost", size: "sm" })}
      disabled={pending}
      onClick={() => run(() => markAlertRead(id), true)}
      title="Marcar como lida"
    >
      {pending ? <Loader2 className="animate-spin" /> : <Check />} <span className="hidden sm:inline">Marcar como lida</span>
    </button>
  );
}
