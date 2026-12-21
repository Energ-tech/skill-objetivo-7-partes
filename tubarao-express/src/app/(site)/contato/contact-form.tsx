"use client";

import Link from "next/link";
import { useState } from "react";
import { CircleCheck, Send } from "lucide-react";
import { ActionForm, Input, Select, SubmitButton, Textarea, useFormCtx } from "@/components/ui/form";
import { FieldError } from "@/components/ui/field-error";
import { submitLead } from "./actions";
import { fleetSizeOptions } from "./fleet-sizes";

export function ContactForm() {
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start py-6">
        <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-600">
          <CircleCheck className="size-6" />
        </span>
        <h3 className="mt-5 font-display text-2xl font-bold text-ink-950">Mensagem enviada</h3>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-600">
          Obrigado pelo contato. Nossa equipe vai analisar as informações e retornar pelo e-mail ou telefone informado.
        </p>
        <button
          type="button"
          onClick={() => setSent(false)}
          className="mt-6 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline"
        >
          Enviar outra mensagem
        </button>
      </div>
    );
  }

  return (
    <ActionForm action={submitLead} onSuccess={() => setSent(true)} className="grid gap-4 sm:grid-cols-2">
      <Input name="name" label="Nome completo" autoComplete="name" required maxLength={120} />
      <Input name="email" type="email" label="E-mail corporativo" autoComplete="email" required maxLength={160} />
      <Input
        name="phone"
        type="tel"
        label="Telefone / WhatsApp"
        autoComplete="tel"
        inputMode="tel"
        placeholder="(00) 00000-0000"
        required
        maxLength={30}
      />
      <Input name="company" label="Empresa" autoComplete="organization" required maxLength={160} />
      <Select
        name="fleet_size"
        label="Tamanho da frota"
        required
        options={fleetSizeOptions}
        placeholder="Selecione"
        wrapperClassName="sm:col-span-2"
      />
      <Textarea
        name="message"
        label="Mensagem"
        rows={4}
        maxLength={2000}
        placeholder="Conte um pouco sobre sua operação e o que você quer controlar."
        wrapperClassName="sm:col-span-2"
      />

      {/* Honeypot anti-spam: invisível para pessoas. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Não preencha este campo</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <ConsentField />

      <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-500">
          <span className="text-brand-600">*</span> Campos obrigatórios
        </p>
        <SubmitButton className="h-11 px-6" pendingText="Enviando…">
          <Send />
          Enviar mensagem
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

function ConsentField() {
  const { defaults, state } = useFormCtx();
  const invalid = !!state.errors?.consent;
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <label className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-600">
        <input
          type="checkbox"
          name="consent"
          defaultChecked={defaults?.consent === "on"}
          aria-invalid={invalid}
          className="mt-0.5 size-4 shrink-0 accent-brand-600"
        />
        <span>
          Autorizo a Tubarão Express a utilizar os dados informados para retornar este contato e enviar informações
          sobre a plataforma, conforme a{" "}
          <Link href="/privacidade" target="_blank" className="font-medium text-brand-700 underline underline-offset-2">
            política de privacidade
          </Link>{" "}
          (LGPD). <span className="text-brand-600">*</span>
        </span>
      </label>
      <FieldError name="consent" />
    </div>
  );
}
