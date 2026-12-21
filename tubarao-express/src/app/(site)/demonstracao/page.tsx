import { Check, KeyRound, LogIn, Mail, TriangleAlert } from "lucide-react";
import { env } from "@/lib/env";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { BrowserFrame, PhoneFrame } from "@/components/site/frames";
import { pageMetadata } from "@/components/site/metadata";
import { Reveal } from "@/components/site/reveal";
import { ScreensGallery } from "@/components/site/screens-gallery";
import { Container, CtaLink, SectionHeading } from "@/components/site/ui";

export const metadata = pageMetadata({
  title: "Demonstração",
  description:
    "Conheça a plataforma Tubarão Express por dentro: telas reais do sistema e acesso ao ambiente de demonstração com dados fictícios.",
  path: "/demonstracao",
});

const tour = [
  "Dashboard com indicadores, custos do período e alertas pendentes",
  "Cadastro de veículos, composições, documentos e motoristas",
  "Pneus por posição no veículo, inspeções de sulco e CPK",
  "Multas com prazos de indicação de condutor e pagamento",
  "Ordens de serviço, planos preventivos, peças e custos",
  "Checklist eletrônico pelo celular e controle de abastecimento",
];

export default function DemoPage() {
  const hasDemo = Boolean(env.demoEmail && env.demoPassword);

  return (
    <>
      <PageHero
        eyebrow="Demonstração"
        title="Conheça a plataforma por dentro"
        description="Navegue pelas telas reais do sistema e, se preferir, acesse o ambiente de demonstração para explorar os módulos com dados fictícios."
        crumbs={[{ label: "Demonstração" }]}
        aside={<BrowserFrame src="/screens/dashboard.png" alt="Dashboard do sistema Tubarão Express" label="Dashboard" preload dark />}
      >
        {hasDemo ? (
          <CtaLink href="/login?demo=1" arrow>
            Acessar ambiente de demonstração
          </CtaLink>
        ) : (
          <CtaLink href="/contato" arrow>
            Solicitar demonstração
          </CtaLink>
        )}
        <CtaLink href="#telas" variant="outlineDark">
          Ver telas do sistema
        </CtaLink>
      </PageHero>

      <section className="bg-white py-20 sm:py-28">
        <Container className="grid items-start gap-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
          <Reveal>
            <SectionHeading
              eyebrow="O que você vai ver"
              title="Todos os módulos conectados em uma única plataforma"
              description="O ambiente de demonstração reproduz a rotina de uma frota: veículos, motoristas, pneus, multas, manutenções, checklists e abastecimentos já cadastrados."
            />
            <ul className="mt-8 space-y-3.5">
              {tour.map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm leading-relaxed text-ink-700">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={100}>
            {hasDemo ? (
              <div className="overflow-hidden rounded-xl border border-ink-200 bg-white shadow-xl shadow-ink-900/5">
                <div className="flex items-center gap-3 bg-ink-950 px-6 py-4 text-white">
                  <KeyRound className="size-5 text-brand-500" />
                  <p className="font-display text-lg font-semibold">Ambiente de demonstração</p>
                </div>
                <div className="space-y-5 p-6">
                  <dl className="grid gap-3 text-sm">
                    <div className="rounded-lg border border-ink-200 bg-ink-50 px-4 py-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">E-mail</dt>
                      <dd className="mt-1 font-mono text-ink-900">{env.demoEmail}</dd>
                    </div>
                    <div className="rounded-lg border border-ink-200 bg-ink-50 px-4 py-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">Senha</dt>
                      <dd className="mt-1 font-mono text-ink-900">{env.demoPassword}</dd>
                    </div>
                  </dl>
                  <p className="flex gap-2.5 rounded-lg bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    Os dados exibidos são fictícios e identificados como demonstração dentro do sistema. Não cadastre
                    informações reais neste ambiente.
                  </p>
                  <CtaLink href="/login?demo=1" className="w-full">
                    <LogIn className="size-4" />
                    Acessar ambiente de demonstração
                  </CtaLink>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-ink-200 bg-ink-50 p-7">
                <Mail className="size-6 text-brand-600" />
                <h3 className="mt-5 text-xl font-semibold text-ink-950">Demonstração guiada</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">
                  Nossa equipe apresenta a plataforma com base na realidade da sua frota e libera um acesso de teste.
                </p>
                <CtaLink href="/contato" className="mt-6 w-full" arrow>
                  Solicitar demonstração
                </CtaLink>
              </div>
            )}
          </Reveal>
        </Container>
      </section>

      <section id="telas" className="scroll-mt-20 bg-ink-50 py-20 sm:py-28">
        <Container>
          <Reveal>
            <SectionHeading align="center" eyebrow="Telas do sistema" title="Navegue pelos principais módulos" />
          </Reveal>
          <Reveal className="mt-12">
            <ScreensGallery />
          </Reveal>
        </Container>
      </section>

      <section className="bg-white py-20 sm:py-28">
        <Container className="grid items-center gap-14 lg:grid-cols-2">
          <Reveal>
            <SectionHeading
              eyebrow="No celular"
              title="Checklist e registros de campo direto do celular"
              description="Motoristas e mecânicos usam a plataforma pelo navegador do celular. O checklist pode ser preenchido mesmo sem sinal e é sincronizado depois."
            />
            <div className="mt-8">
              <CtaLink href="/solucoes/checklist" variant="dark" arrow>
                Conhecer o checklist eletrônico
              </CtaLink>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <PhoneFrame src="/screens/checklist-mobile.png" alt="Checklist eletrônico no celular" />
          </Reveal>
        </Container>
      </section>

      <CtaBand
        title="Prefere uma apresentação com a nossa equipe?"
        description="Mostramos a plataforma aplicada à sua operação e tiramos as dúvidas sobre implantação."
      />
    </>
  );
}
