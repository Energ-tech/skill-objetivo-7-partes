"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";
import type { ActionState } from "@/lib/types";

/** Botão que executa uma Server Action sem confirmação (ações reversíveis). */
export function InlineAction({
  action,
  children,
  variant = "outline",
  size = "md",
  className,
  title,
}: {
  action: () => Promise<ActionState>;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "icon";
  className?: string;
  title?: string;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={pending}
      className={buttonClass({ variant, size }, className)}
      onClick={() =>
        start(async () => {
          const res = await action();
          if (res.ok) {
            if (res.message) toast.success(res.message);
            if (res.redirectTo) router.push(res.redirectTo);
            else router.refresh();
          } else toast.error(res.message ?? "Não foi possível concluir.");
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : null}
      {children}
    </button>
  );
}
