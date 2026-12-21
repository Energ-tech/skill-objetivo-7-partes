"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { ActionState } from "@/lib/types";
import { buttonClass, type ButtonVariant } from "./button";
import { Dialog } from "./dialog";

/** Botão que pede confirmação e executa uma Server Action. */
export function ConfirmAction({
  action,
  title,
  description,
  confirmLabel = "Confirmar",
  children,
  variant = "danger",
  size = "sm",
  className,
  danger = true,
}: {
  action: () => Promise<ActionState>;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "icon";
  className?: string;
  danger?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  function run() {
    start(async () => {
      const res = await action();
      if (res.ok) {
        toast.success(res.message ?? "Concluído.");
        setOpen(false);
        if (res.redirectTo) router.push(res.redirectTo);
        else router.refresh();
      } else {
        toast.error(res.message ?? "Não foi possível concluir.");
      }
    });
  }

  return (
    <>
      <button type="button" className={buttonClass({ variant, size }, className)} onClick={() => setOpen(true)}>
        {children}
      </button>
      <Dialog open={open} onClose={() => !pending && setOpen(false)} title={title}>
        {description && <div className="text-sm text-ink-600">{description}</div>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={buttonClass({ variant: "outline" })} onClick={() => setOpen(false)} disabled={pending}>
            Cancelar
          </button>
          <button type="button" className={buttonClass({ variant: danger ? "primary" : "secondary" })} onClick={run} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </Dialog>
    </>
  );
}
