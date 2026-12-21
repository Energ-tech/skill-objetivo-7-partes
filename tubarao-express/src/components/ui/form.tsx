"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/format";
import type { ActionState } from "@/lib/types";
import { buttonClass, type ButtonVariant } from "./button";

type FormCtx = { state: ActionState; defaults?: Record<string, unknown> };
const Ctx = createContext<FormCtx>({ state: {} });
export const useFormCtx = () => useContext(Ctx);

/**
 * Formulário ligado a uma Server Action (useActionState).
 * Mostra toasts de sucesso/erro, erros por campo e redireciona quando a action retorna redirectTo.
 */
export function ActionForm({
  action,
  defaults,
  children,
  className,
  resetOnSuccess,
  onSuccess,
  successToast = true,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (s: ActionState) => void;
  successToast?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  // Remonta o formulário após cada erro para reaplicar os valores digitados.
  const [prevState, setPrevState] = useState<ActionState>(state);
  const [errorCount, setErrorCount] = useState(0);
  if (prevState !== state) {
    setPrevState(state);
    if (state.ok === false) setErrorCount((n) => n + 1);
  }

  useEffect(() => {
    if (state.ok === undefined) return;
    if (state.ok) {
      if (successToast && state.message) toast.success(state.message);
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
      if (state.redirectTo) router.push(state.redirectTo);
      else router.refresh();
    } else if (state.message) {
      toast.error(state.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Em caso de erro, os valores enviados são reaplicados para não perder o que foi digitado.
  const merged = state.ok === false && state.values ? { ...defaults, ...state.values } : defaults;

  return (
    <Ctx.Provider value={{ state, defaults: merged }}>
      <form ref={ref} action={formAction} className={className} noValidate key={errorCount}>
        {state.ok === false && state.errors && Object.keys(state.errors).length > 0 && (
          <div role="alert" className="mb-4 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
            Corrija os campos destacados antes de salvar.
          </div>
        )}
        {children}
      </form>
    </Ctx.Provider>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  className,
  pendingText = "Salvando…",
}: {
  children: ReactNode;
  variant?: ButtonVariant;
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass({ variant }, className)}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? pendingText : children}
    </button>
  );
}

function useField(name: string) {
  const { state, defaults } = useFormCtx();
  const error = state.errors?.[name]?.[0];
  const raw = defaults?.[name];
  const def = raw === null || raw === undefined ? undefined : String(raw);
  return { error, def };
}

export function Field({
  label,
  name,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  name?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { state } = useFormCtx();
  const error = name ? state.errors?.[name]?.[0] : undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={name} className="block text-xs font-semibold text-ink-700">
        {label}
        {required && <span className="ml-0.5 text-brand-600">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-brand-700">{error}</p>
      ) : hint ? (
        <p className="text-xs text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
}

type InputProps = Omit<ComponentProps<"input">, "name"> & { name: string; label?: string; hint?: string; wrapperClassName?: string };

export function Input({ name, label, hint, required, wrapperClassName, className, defaultValue, ...props }: InputProps) {
  const { error, def } = useField(name);
  const input = (
    <input
      id={name}
      name={name}
      aria-invalid={!!error}
      required={required}
      defaultValue={defaultValue ?? (props.type === "checkbox" ? undefined : def)}
      defaultChecked={props.type === "checkbox" ? def === "true" || def === "on" : undefined}
      className={cn(props.type === "checkbox" ? "size-4 rounded border-ink-300 accent-brand-600" : "input", className)}
      {...props}
    />
  );
  if (!label) return input;
  return (
    <Field label={label} name={name} hint={hint} required={required} className={wrapperClassName}>
      {input}
    </Field>
  );
}

type SelectProps = Omit<ComponentProps<"select">, "name"> & {
  name: string;
  label?: string;
  hint?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  wrapperClassName?: string;
};

export function Select({ name, label, hint, required, options, placeholder, wrapperClassName, className, defaultValue, ...props }: SelectProps) {
  const { error, def } = useField(name);
  const select = (
    <select
      id={name}
      name={name}
      aria-invalid={!!error}
      required={required}
      defaultValue={defaultValue ?? def ?? ""}
      className={cn("input pr-8", className)}
      {...props}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
  if (!label) return select;
  return (
    <Field label={label} name={name} hint={hint} required={required} className={wrapperClassName}>
      {select}
    </Field>
  );
}

type TextareaProps = Omit<ComponentProps<"textarea">, "name"> & { name: string; label?: string; hint?: string; wrapperClassName?: string };

export function Textarea({ name, label, hint, required, wrapperClassName, className, defaultValue, ...props }: TextareaProps) {
  const { error, def } = useField(name);
  const el = (
    <textarea
      id={name}
      name={name}
      aria-invalid={!!error}
      required={required}
      rows={3}
      defaultValue={defaultValue ?? def}
      className={cn("input min-h-20", className)}
      {...props}
    />
  );
  if (!label) return el;
  return (
    <Field label={label} name={name} hint={hint} required={required} className={wrapperClassName}>
      {el}
    </Field>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-b border-ink-100 py-6 first:pt-0 last:border-0 lg:grid-cols-[220px_1fr]">
      <div>
        <h3 className="font-display text-sm font-semibold text-ink-900">{title}</h3>
        {description && <p className="mt-1 text-xs text-ink-500">{description}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  );
}

export function FormActions({ children }: { children: ReactNode }) {
  return <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-ink-100 pt-5">{children}</div>;
}
