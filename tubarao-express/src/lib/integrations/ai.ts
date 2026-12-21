import "server-only";
import { IntegrationNotConfiguredError, type AIProvider, type AIRequest } from "./types";

export const AI_ENV = ["ANTHROPIC_API_KEY"] as const;

/** Anthropic Claude API — contrato preparado para análises (ex.: leitura de autos de infração). */
export const aiProvider: AIProvider = {
  id: "anthropic_claude",
  isConfigured: () => AI_ENV.every((v) => !!process.env[v]),
  async complete(request: AIRequest) {
    void request;
    throw new IntegrationNotConfiguredError("anthropic_claude", "Anthropic Claude API");
  },
};
