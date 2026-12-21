import "server-only";
import { z } from "zod";
import { getSession, can, type Session } from "@/lib/auth";
import type { ActionState, AppAction, AppModule } from "@/lib/types";

export class ActionError extends Error {}

/** Converte FormData em objeto simples (campos vazios viram undefined). */
export function formToObject(fd: FormData) {
  const obj: Record<string, string | string[] | undefined> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue;
    if (k.endsWith("[]")) {
      const key = k.slice(0, -2);
      (obj[key] as string[] | undefined) ??= [];
      (obj[key] as string[]).push(v);
    } else {
      obj[k] = v.trim() === "" ? undefined : v.trim();
    }
  }
  return obj;
}

export function valuesOf(fd: FormData) {
  const values: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") values[k] = v;
  return values;
}

/** Traduz erros do PostgreSQL/PostgREST para mensagens amigáveis. */
export function dbErrorMessage(error: { code?: string; message?: string; details?: string } | null): string {
  if (!error) return "Erro desconhecido.";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`;
  switch (error.code) {
    case "23505":
      return "Já existe um registro com esses dados (valor duplicado).";
    case "23503":
      return "Este registro está vinculado a outros dados e não pode ser alterado/excluído.";
    case "23514":
      return "Algum valor informado está fora do formato permitido.";
    case "42501":
      return "Você não tem permissão para realizar esta ação.";
    case "PGRST116":
      return "Registro não encontrado ou sem permissão de acesso.";
  }
  if (/row-level security/i.test(msg)) return "Você não tem permissão para realizar esta ação.";
  return "Não foi possível salvar. Tente novamente.";
}

export function zodErrors(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_form";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

/** Wrapper padrão: checa sessão + permissão e captura erros. */
export async function withPermission(
  module: AppModule,
  action: AppAction,
  fn: (session: Session) => Promise<ActionState>,
): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sua sessão expirou. Entre novamente." };
  if (!can(session, module, action)) return { ok: false, message: "Você não tem permissão para realizar esta ação." };
  try {
    return await fn(session);
  } catch (e) {
    if (e instanceof ActionError) return { ok: false, message: e.message };
    // redirect()/notFound() do Next lançam erros especiais que devem propagar
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error(e);
    return { ok: false, message: "Erro inesperado. Tente novamente." };
  }
}

// ---------- Helpers de validação (Zod) ----------
export const zText = (max = 500) => z.string().max(max, `Máximo de ${max} caracteres`).optional();
export const zRequired = (label: string, max = 200) =>
  z.string({ error: `${label} é obrigatório` }).min(1, `${label} é obrigatório`).max(max, `Máximo de ${max} caracteres`);
export const zNumber = (label: string, opts: { min?: number; max?: number } = {}) =>
  z.preprocess(
    (v) => (v === undefined || v === "" ? undefined : (parseDecimal(String(v)) ?? Number.NaN)),
    z
      .number({ error: `${label} inválido` })
      .min(opts.min ?? 0, `${label} deve ser no mínimo ${opts.min ?? 0}`)
      .max(opts.max ?? 1e12, `${label} acima do permitido`),
  );
export const zOptNumber = (label: string, opts: { min?: number; max?: number } = {}) =>
  zNumber(label, opts).optional();
export const zDate = (label: string) =>
  z.string({ error: `${label} é obrigatória` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${label} inválida`);
export const zOptDate = (label: string) => zDate(label).optional();
export const zUuid = (label: string) => z.uuid({ error: `Selecione ${label}` });
export const zOptUuid = (label: string) => z.uuid({ error: `${label} inválido` }).optional();
export const zBool = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** Normaliza decimal em formato brasileiro ("1.234,56") ou internacional. */
export function parseDecimal(v: string | undefined | null) {
  if (v === undefined || v === null || v === "") return null;
  const s = String(v).trim();
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return Number.isFinite(n) ? n : null;
}
