/** Contratos das integrações externas. Nenhuma implementação simula dados. */

export type IntegrationCategory = "multas" | "mensageria" | "ia" | "telemetria";
export type IntegrationStatus = "nao_configurado" | "configurado";

export interface IntegrationProvider {
  id: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  status: IntegrationStatus;
  /** O que a empresa precisa providenciar (credenciais, convênio, certificado...). */
  requirements: string[];
  /** Variáveis de ambiente lidas no servidor. */
  envVars: string[];
  /** Link para a documentação oficial (quando houver). */
  docsUrl?: string;
}

export class IntegrationNotConfiguredError extends Error {
  constructor(public readonly providerId: string, providerName: string) {
    super(`Integração "${providerName}" não configurada. Nenhuma consulta é simulada: configure as credenciais oficiais para habilitá-la.`);
    this.name = "IntegrationNotConfiguredError";
  }
}

// ---------------- Multas ----------------
export interface FineQueryParams {
  /** Placas (formato ABC1D23) a consultar. */
  plates?: string[];
  /** RENAVAMs dos veículos. */
  renavams?: string[];
  /** CNPJ do proprietário (para consultas por frota). */
  ownerCnpj?: string;
  /** Data inicial das infrações (YYYY-MM-DD). */
  since?: string;
}

export interface ExternalInfraction {
  externalId: string;
  source: string;
  aitNumber: string;
  authority: string;
  plate: string;
  infractionCode?: string;
  description: string;
  location?: string;
  city?: string;
  state?: string;
  infractionAt: string;
  amount: number;
  dueDate?: string;
  indicationDeadline?: string;
  points?: number;
}

export interface FineProvider {
  readonly id: string;
  readonly name: string;
  isConfigured(): boolean;
  fetchInfractions(params: FineQueryParams): Promise<ExternalInfraction[]>;
}

// ---------------- Mensageria ----------------
export interface WhatsAppMessage {
  /** Número no formato E.164 (ex.: 5511999999999). */
  to: string;
  /** Nome do template aprovado na Meta (mensagens iniciadas pela empresa). */
  template?: string;
  templateParams?: string[];
  /** Texto livre (apenas dentro da janela de 24h de atendimento). */
  text?: string;
}

export interface WhatsAppProvider {
  readonly id: string;
  isConfigured(): boolean;
  sendMessage(message: WhatsAppMessage): Promise<{ messageId: string }>;
}

// ---------------- Inteligência artificial ----------------
export interface AIRequest {
  system?: string;
  prompt: string;
  maxTokens?: number;
}

export interface AIProvider {
  readonly id: string;
  isConfigured(): boolean;
  complete(request: AIRequest): Promise<{ text: string }>;
}
