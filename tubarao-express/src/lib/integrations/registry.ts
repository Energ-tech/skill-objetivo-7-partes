import "server-only";
import type { IntegrationProvider } from "./types";
import { fineEnvVars, UFS } from "./fines";
import { WHATSAPP_ENV } from "./whatsapp";
import { AI_ENV } from "./ai";

export * from "./types";

const configured = (vars: readonly string[]) => (vars.length > 0 && vars.every((v) => !!process.env[v]) ? "configurado" : "nao_configurado");

const OFFICIAL_REQS = [
  "Convênio ou credenciamento formal junto ao órgão",
  "Certificado digital e-CNPJ (A1) da empresa proprietária dos veículos",
  "Credenciais de acesso à API (client id / secret) fornecidas pelo órgão",
  "Homologação do cliente conforme manual técnico oficial",
];

function provider(p: Omit<IntegrationProvider, "status">): IntegrationProvider {
  return { ...p, status: configured(p.envVars) };
}

/** Lista de provedores (status calculado a partir das variáveis de ambiente do servidor). */
export function getIntegrationProviders(): IntegrationProvider[] {
  const detranConfigured = UFS.filter((uf) => fineEnvVars(`detran_${uf}`).every((v) => !!process.env[v]));
  return [
    {
      id: "detran",
      name: "DETRAN (por UF)",
      category: "multas",
      description:
        "Consulta de autuações e penalidades nos DETRANs estaduais. Cada UF possui serviço, convênio e regras próprias." +
        (detranConfigured.length ? ` Configurado para: ${detranConfigured.join(", ")}.` : ""),
      status: detranConfigured.length > 0 ? "configurado" : "nao_configurado",
      requirements: [...OFFICIAL_REQS, "Um convênio separado para cada estado onde a frota é licenciada"],
      envVars: ["DETRAN_<UF>_API_URL", "DETRAN_<UF>_CLIENT_ID", "DETRAN_<UF>_CLIENT_SECRET"],
    },
    provider({
      id: "prf",
      name: "PRF — Polícia Rodoviária Federal",
      category: "multas",
      description: "Infrações registradas em rodovias federais.",
      requirements: OFFICIAL_REQS,
      envVars: fineEnvVars("prf"),
    }),
    provider({
      id: "dnit",
      name: "DNIT",
      category: "multas",
      description: "Autuações por equipamentos de fiscalização eletrônica em rodovias federais.",
      requirements: OFFICIAL_REQS,
      envVars: fineEnvVars("dnit"),
    }),
    provider({
      id: "antt",
      name: "ANTT",
      category: "multas",
      description: "Infrações de transporte rodoviário de cargas (RNTRC, excesso de peso, evasão de pedágio).",
      requirements: [...OFFICIAL_REQS, "Registro ativo no RNTRC"],
      envVars: fineEnvVars("antt"),
    }),
    provider({
      id: "senatran",
      name: "SENATRAN / SNE",
      category: "multas",
      description:
        "Sistema de Notificação Eletrônica: recebimento de notificações e desconto de 40% para quem adere. Integração por API exige credenciamento.",
      requirements: [...OFFICIAL_REQS, "Adesão da empresa ao SNE no portal gov.br (conta jurídica)"],
      envVars: fineEnvVars("senatran"),
    }),
    provider({
      id: "whatsapp_cloud",
      name: "WhatsApp Business (Meta Cloud API)",
      category: "mensageria",
      description: "Envio de alertas (multas, CNH, manutenções) para gestores e motoristas por WhatsApp.",
      requirements: [
        "Conta Meta Business verificada",
        "Número de telefone dedicado registrado na WhatsApp Business Platform",
        "Templates de mensagem aprovados pela Meta",
        "Token de acesso permanente (usuário do sistema)",
      ],
      envVars: [...WHATSAPP_ENV],
      docsUrl: "https://developers.facebook.com/docs/whatsapp/cloud-api",
    }),
    provider({
      id: "anthropic_claude",
      name: "Anthropic Claude API",
      category: "ia",
      description: "Inteligência artificial para leitura de autos de infração, notas fiscais e análises de custos.",
      requirements: ["Conta na Anthropic Console com faturamento ativo", "Chave de API (ANTHROPIC_API_KEY)", "Revisão de LGPD sobre dados enviados"],
      envVars: [...AI_ENV],
      docsUrl: "https://docs.anthropic.com",
    }),
    provider({
      id: "telemetria",
      name: "Telemetria / rastreamento",
      category: "telemetria",
      description: "Importação automática de hodômetro, localização e eventos de condução do rastreador da frota.",
      requirements: ["Contrato com o fornecedor de rastreamento", "Acesso à API do fornecedor (URL e token)", "Mapeamento dos equipamentos às placas"],
      envVars: ["TELEMETRY_API_URL", "TELEMETRY_API_TOKEN"],
    }),
  ];
}
