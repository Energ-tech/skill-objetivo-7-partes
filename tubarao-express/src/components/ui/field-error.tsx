"use client";
import { useFormCtx } from "./form";

export function FieldError({ name }: { name: string }) {
  const { state } = useFormCtx();
  const e = state.errors?.[name]?.[0];
  return e ? <p className="text-xs font-medium text-brand-700">{e}</p> : null;
}
