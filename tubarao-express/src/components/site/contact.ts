import { env } from "@/lib/env";

export const WHATSAPP_DEFAULT_MESSAGE =
  "Olá! Gostaria de conhecer a plataforma de gestão de frotas da Tubarão Express.";

export function whatsappDigits() {
  return env.whatsapp.replace(/\D/g, "");
}

export function whatsappHref(message = WHATSAPP_DEFAULT_MESSAGE) {
  const digits = whatsappDigits();
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** Formata o número do WhatsApp (DDI 55) para exibição. */
export function whatsappDisplay() {
  const d = whatsappDigits();
  if (!d) return "";
  const m = d.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : `+${d}`;
}
