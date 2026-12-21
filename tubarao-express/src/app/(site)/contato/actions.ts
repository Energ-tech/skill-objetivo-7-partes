"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { formToObject, valuesOf, zodErrors } from "@/lib/actions";
import type { ActionState } from "@/lib/types";
import { FLEET_SIZES } from "./fleet-sizes";


const schema = z.object({
  name: z
    .string({ error: "Informe seu nome" })
    .min(2, "Informe seu nome completo")
    .max(120, "Máximo de 120 caracteres"),
  email: z
    .string({ error: "Informe seu e-mail" })
    .max(160, "Máximo de 160 caracteres")
    .pipe(z.email({ error: "E-mail inválido" })),
  phone: z
    .string({ error: "Informe um telefone ou WhatsApp" })
    .max(30, "Telefone inválido")
    .refine((v) => {
      const d = v.replace(/\D/g, "");
      return d.length >= 10 && d.length <= 13;
    }, "Informe o telefone com DDD"),
  company: z.string({ error: "Informe a empresa" }).min(2, "Informe a empresa").max(160, "Máximo de 160 caracteres"),
  fleet_size: z.enum(FLEET_SIZES, { error: "Selecione o tamanho da frota" }),
  message: z.string().max(2000, "Máximo de 2000 caracteres").optional(),
  consent: z.literal("on", { error: "É necessário autorizar o contato para enviar" }),
});

/** Recebe o formulário de contato do site e grava em public.leads. */
export async function submitLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const values = valuesOf(fd);
  delete values.website;

  // Honeypot: robôs preenchem o campo oculto. Fingimos sucesso e descartamos.
  if (typeof fd.get("website") === "string" && String(fd.get("website")).trim() !== "") {
    return { ok: true, message: "Mensagem enviada. Em breve entraremos em contato." };
  }

  const parsed = schema.safeParse(formToObject(fd));
  if (!parsed.success) {
    return { ok: false, message: "Verifique os campos do formulário.", errors: zodErrors(parsed.error), values };
  }
  const data = parsed.data;
  const email = data.email.toLowerCase();

  try {
    const admin = createAdminClient();

    // Limite simples: um envio por e-mail a cada 2 minutos.
    const since = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("email", email)
      .gte("created_at", since);
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      return {
        ok: false,
        message: "Recebemos uma mensagem deste e-mail há instantes. Aguarde alguns minutos antes de enviar novamente.",
        values,
      };
    }

    const { error } = await admin.from("leads").insert({
      name: data.name,
      email,
      phone: data.phone,
      company: data.company,
      fleet_size: data.fleet_size,
      message: data.message ?? null,
      consent: true,
      source: "site",
    });
    if (error) throw error;
  } catch (e) {
    console.error("Falha ao registrar lead", e);
    return { ok: false, message: "Não foi possível enviar sua mensagem agora. Tente novamente ou fale pelo WhatsApp.", values };
  }

  return { ok: true, message: "Mensagem enviada. Em breve entraremos em contato." };
}
