"use client";

import { useState, type ReactNode } from "react";
import type { ActionState } from "@/lib/types";
import { buttonClass, type ButtonVariant } from "./button";
import { Dialog } from "./dialog";
import { ActionForm, SubmitButton } from "./form";

/** Botão que abre um formulário em modal ligado a uma Server Action. */
export function DialogForm({
  trigger,
  title,
  description,
  action,
  defaults,
  children,
  submitLabel = "Salvar",
  variant = "primary",
  size = "md",
  dialogSize = "lg",
  className,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  children: ReactNode;
  submitLabel?: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  dialogSize?: "md" | "lg" | "xl";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={buttonClass({ variant, size }, className)} onClick={() => setOpen(true)}>
        {trigger}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} description={description} size={dialogSize}>
        <ActionForm action={action} defaults={defaults} onSuccess={() => setOpen(false)}>
          <div className="grid gap-4 sm:grid-cols-2">{children}</div>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className={buttonClass({ variant: "outline" })} onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <SubmitButton>{submitLabel}</SubmitButton>
          </div>
        </ActionForm>
      </Dialog>
    </>
  );
}
