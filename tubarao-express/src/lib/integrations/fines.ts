import "server-only";
import { IntegrationNotConfiguredError, type ExternalInfraction, type FineProvider, type FineQueryParams } from "./types";

/**
 * Provedores oficiais de multas. Cada órgão exige convênio/credenciais próprios;
 * enquanto não houver integração homologada, a chamada lança erro explícito.
 * Nenhum dado é simulado.
 */
export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE",
  "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] as const;
export type UF = (typeof UFS)[number];

class OfficialFineProvider implements FineProvider {
  constructor(
    public readonly id: string,
    public readonly name: string,
    private readonly envVars: string[],
  ) {}

  isConfigured() {
    return this.envVars.every((v) => !!process.env[v]);
  }

  async fetchInfractions(params: FineQueryParams): Promise<ExternalInfraction[]> {
    void params;
    // Mesmo com variáveis presentes, o cliente oficial ainda precisa ser implementado
    // conforme o manual técnico do órgão (após assinatura do convênio).
    throw new IntegrationNotConfiguredError(this.id, this.name);
  }
}

export function fineEnvVars(id: string) {
  const key = id.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  return [`${key}_API_URL`, `${key}_CLIENT_ID`, `${key}_CLIENT_SECRET`];
}

export const detranProvider = (uf: UF): FineProvider =>
  new OfficialFineProvider(`detran_${uf.toLowerCase()}`, `DETRAN-${uf}`, fineEnvVars(`detran_${uf}`));

export const prfProvider: FineProvider = new OfficialFineProvider("prf", "PRF", fineEnvVars("prf"));
export const dnitProvider: FineProvider = new OfficialFineProvider("dnit", "DNIT", fineEnvVars("dnit"));
export const anttProvider: FineProvider = new OfficialFineProvider("antt", "ANTT", fineEnvVars("antt"));
export const senatranProvider: FineProvider = new OfficialFineProvider("senatran", "SENATRAN / SNE", fineEnvVars("senatran"));
