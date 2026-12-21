import "server-only";
import { IntegrationNotConfiguredError, type WhatsAppMessage, type WhatsAppProvider } from "./types";

export const WHATSAPP_ENV = ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID"] as const;

/** WhatsApp Business Platform (Meta Cloud API) — contrato preparado, envio ainda não habilitado. */
export const whatsappProvider: WhatsAppProvider = {
  id: "whatsapp_cloud",
  isConfigured: () => WHATSAPP_ENV.every((v) => !!process.env[v]),
  async sendMessage(message: WhatsAppMessage) {
    void message;
    throw new IntegrationNotConfiguredError("whatsapp_cloud", "WhatsApp (Meta Cloud API)");
  },
};
