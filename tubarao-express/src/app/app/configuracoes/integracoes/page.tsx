import type { Metadata } from "next";
import { Bot, CheckCircle2, CircleDashed, FileWarning, Info, MessageCircle, Radio } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requirePermission } from "@/lib/auth";
import { getIntegrationProviders, type IntegrationCategory } from "@/lib/integrations/registry";

export const metadata: Metadata = { title: "Integrações" };

const CATEGORIES: { key: IntegrationCategory; label: string; description: string; icon: typeof Bot }[] = [
  { key: "multas", label: "Consulta de multas", description: "Órgãos de trânsito e transporte. Hoje as multas são lançadas manualmente no módulo Multas.", icon: FileWarning },
  { key: "mensageria", label: "Mensageria", description: "Envio de alertas fora do sistema.", icon: MessageCircle },
  { key: "ia", label: "Inteligência artificial", description: "Leitura de documentos e análises assistidas.", icon: Bot },
  { key: "telemetria", label: "Telemetria", description: "Dados automáticos dos rastreadores.", icon: Radio },
];

export default async function IntegrationsPage() {
  await requirePermission("settings");
  const providers = getIntegrationProviders();
  const configured = providers.filter((p) => p.status === "configurado").length;

  return (
    <>
      <PageHeader
        title="Integrações"
        description="Conexões com órgãos oficiais e serviços externos."
        breadcrumbs={[{ label: "Configurações", href: "/app/configuracoes" }, { label: "Integrações" }]}
        actions={<Badge tone={configured ? "success" : "neutral"}>{configured} de {providers.length} configurada(s)</Badge>}
      />
      <div className="mb-6 flex gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <Info className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">Nenhuma consulta é simulada.</p>
          <p className="mt-0.5 text-sky-800">
            A arquitetura já está preparada (contratos e pontos de integração), mas cada serviço só é ativado com credenciais oficiais
            configuradas nas variáveis de ambiente do servidor. Enquanto isso, o sistema não exibe dados externos fictícios —
            multas e demais registros são lançados manualmente. O status abaixo reflete a configuração real do ambiente.
          </p>
        </div>
      </div>
      <div className="space-y-8">
        {CATEGORIES.map((c) => {
          const items = providers.filter((p) => p.category === c.key);
          if (items.length === 0) return null;
          return (
            <section key={c.key}>
              <div className="mb-3 flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-ink-900 text-white">
                  <c.icon className="size-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-ink-900">{c.label}</h2>
                  <p className="text-xs text-ink-500">{c.description}</p>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {items.map((p) => (
                  <Card key={p.id} className="flex flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display font-semibold text-ink-900">{p.name}</h3>
                      {p.status === "configurado" ? (
                        <Badge tone="success">Configurado</Badge>
                      ) : (
                        <Badge tone="neutral">Não configurado</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-ink-600">{p.description}</p>
                    <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-ink-500">O que é necessário</p>
                    <ul className="mt-1.5 space-y-1 text-sm text-ink-700">
                      {p.requirements.map((r) => (
                        <li key={r} className="flex gap-2">
                          {p.status === "configurado" ? (
                            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                          ) : (
                            <CircleDashed className="mt-0.5 size-3.5 shrink-0 text-ink-400" />
                          )}
                          {r}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto pt-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Variáveis de ambiente</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {p.envVars.map((v) => (
                          <code key={v} className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[11px] text-ink-700">{v}</code>
                        ))}
                      </div>
                      {p.docsUrl && (
                        <a href={p.docsUrl} target="_blank" rel="noreferrer noopener" className="mt-3 inline-block text-xs font-medium text-brand-700 hover:underline">
                          Documentação oficial ↗
                        </a>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
