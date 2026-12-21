import { Boxes, Building2, Eye, Factory, Layers, ShieldCheck, Smartphone, Target, Truck } from "lucide-react";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { pageMetadata } from "@/components/site/metadata";
import { Reveal } from "@/components/site/reveal";
import { Container, CtaLink, SectionHeading } from "@/components/site/ui";

export const metadata = pageMetadata({
  title: "Sobre",
  description:
    "A Tubarão Express é especializada em gestão e controle operacional de frotas, com uma plataforma SaaS multiempresa para transportadoras, empresas de logística e frotas próprias.",
  path: "/sobre",
});

const audiences = [
  { icon: Truck, title: "Transportadoras", text: "Operações rodoviárias com cavalos mecânicos, carretas e composições, em que pneus e combustível pesam no custo do frete." },
  { icon: Boxes, title: "Empresas de logística", text: "Frotas de distribuição com alto giro de veículos e motoristas, que precisam de checklist diário e manutenção em dia." },
  { icon: Factory, title: "Empresas com frota própria", text: "Indústrias, comércio e prestadores de serviço que mantêm veículos próprios e querem saber quanto cada um custa." },
];

const principles = [
  { icon: Layers, title: "Informação centralizada", text: "Um único lugar para veículos, motoristas, pneus, multas, manutenção, checklist e abastecimento." },
  { icon: Eye, title: "Dado confiável", text: "Registro feito por quem está na operação, com histórico de alterações e responsáveis identificados." },
  { icon: Smartphone, title: "Simples em campo", text: "Telas pensadas para o motorista e o mecânico, no celular, inclusive sem conexão." },
  { icon: ShieldCheck, title: "Segurança por padrão", text: "Isolamento entre empresas, perfis de acesso e conformidade com a LGPD desde a arquitetura." },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="Sobre a Tubarão Express"
        title="Gestão e controle operacional de frotas"
        description="A Tubarão Express desenvolve e opera uma plataforma para que gestores de frota tenham controle real sobre a operação: o que cada veículo faz, quanto custa e o que precisa de atenção."
        crumbs={[{ label: "Sobre" }]}
      >
        <CtaLink href="/contato" arrow>
          Fale com a gente
        </CtaLink>
        <CtaLink href="/demonstracao" variant="outlineDark">
          Ver a plataforma
        </CtaLink>
      </PageHero>

      <section className="bg-white py-20 sm:py-28">
        <Container className="grid gap-14 lg:grid-cols-2 lg:gap-20">
          <Reveal>
            <SectionHeading eyebrow="Quem somos" title="Conhecimento de operação transformado em software" />
          </Reveal>
          <Reveal delay={100} className="space-y-5 text-base leading-relaxed text-ink-600 lg:pt-10">
            <p>
              Em muitas empresas, a gestão da frota depende de planilhas, cadernos de oficina, notificações de multa
              perdidas em caixas de e-mail e da memória de quem está há mais tempo na operação. O resultado é custo alto e
              decisão tomada sem dados.
            </p>
            <p>
              A Tubarão Express nasceu para mudar isso. Reunimos em uma única plataforma os controles que mais pesam no
              custo de uma frota — pneus, multas, manutenção, checklist e abastecimento — conectados ao cadastro de
              veículos e motoristas e aos indicadores que a gestão precisa acompanhar.
            </p>
          </Reveal>
        </Container>
      </section>

      <section className="bg-ink-50 py-20 sm:py-24">
        <Container className="grid gap-5 lg:grid-cols-2">
          <Reveal className="h-full">
            <div className="relative h-full overflow-hidden rounded-xl bg-ink-950 p-8 text-white sm:p-10">
              <span aria-hidden className="absolute -right-8 top-0 h-full w-16 -skew-x-[28deg] bg-brand-600" />
              <Target className="relative size-7 text-brand-500" />
              <h2 className="relative mt-6 text-2xl font-bold sm:text-3xl">Missão</h2>
              <p className="relative mt-4 max-w-md text-base leading-relaxed text-ink-300">
                Centralizar as informações da frota e reduzir custos operacionais, dando ao gestor visibilidade e controle
                sobre cada veículo.
              </p>
            </div>
          </Reveal>
          <Reveal delay={100} className="h-full">
            <div className="h-full rounded-xl border border-ink-200 bg-white p-8 sm:p-10">
              <Building2 className="size-7 text-brand-600" />
              <h2 className="mt-6 text-2xl font-bold text-ink-950 sm:text-3xl">Plataforma SaaS multiempresa</h2>
              <p className="mt-4 text-base leading-relaxed text-ink-600">
                A plataforma é acessada pelo navegador e pelo celular, sem instalação de servidores. Cada empresa tem seu
                próprio ambiente, com filiais, usuários e permissões, e dados isolados das demais empresas.
              </p>
            </div>
          </Reveal>
        </Container>
      </section>

      <section className="bg-white py-20 sm:py-28">
        <Container>
          <Reveal>
            <SectionHeading eyebrow="Para quem" title="Feita para quem vive a rotina da frota" />
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {audiences.map((a, i) => (
              <Reveal key={a.title} delay={i * 80}>
                <div className="h-full rounded-xl border border-ink-200 p-7">
                  <a.icon className="size-6 text-brand-600" strokeWidth={1.75} />
                  <h3 className="mt-5 text-lg font-semibold text-ink-950">{a.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">{a.text}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal className="mt-20">
            <SectionHeading eyebrow="Princípios" title="Como pensamos o produto" />
          </Reveal>
          <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {principles.map((p, i) => (
              <Reveal key={p.title} delay={i * 80} className="border-t-2 border-ink-950 pt-6">
                <p.icon className="size-5 text-brand-600" />
                <h3 className="mt-4 text-lg font-semibold text-ink-950">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{p.text}</p>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
