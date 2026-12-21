import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarClock,
  ChartColumn,
  Check,
  CircleDot,
  ClipboardCheck,
  DatabaseBackup,
  FileSpreadsheet,
  Gauge,
  History,
  KeyRound,
  Layers,
  Lock,
  Receipt,
  ShieldCheck,
  Truck,
  Users,
  WifiOff,
  Wrench,
} from "lucide-react";
import { BrowserFrame, PhoneFrame } from "@/components/site/frames";
import { CtaBand } from "@/components/site/blocks";
import { pageMetadata } from "@/components/site/metadata";
import { Reveal } from "@/components/site/reveal";
import { ScreensGallery } from "@/components/site/screens-gallery";
import { solutions } from "@/components/site/solutions";
import { Container, CtaLink, DarkBackdrop, DiagonalAccent, Eyebrow, SectionHeading, SpeedLines } from "@/components/site/ui";

export const metadata = pageMetadata({
  title: "Tubarão Express | Gestão e controle operacional de frotas",
  description:
    "Plataforma de gestão de frotas para transportadoras e empresas com frota própria: pneus, multas, manutenção, checklist eletrônico, abastecimento, relatórios e dashboard.",
  path: "/",
  absoluteTitle: true,
});

const problems = [
  {
    icon: CircleDot,
    title: "Pneus sem controle de vida útil",
    text: "Não se sabe quanto cada pneu rodou, quantas recapagens recebeu nem qual marca entrega o menor custo por quilômetro.",
  },
  {
    icon: CalendarClock,
    title: "Multas e prazos perdidos",
    text: "Notificações chegam por vários caminhos, a indicação de condutor passa do prazo e o desconto de pagamento é perdido.",
  },
  {
    icon: Wrench,
    title: "Manutenções desorganizadas",
    text: "Preventivas esquecidas, ordens de serviço no papel e nenhum histórico confiável do que foi feito em cada veículo.",
  },
  {
    icon: Receipt,
    title: "Custo real por veículo desconhecido",
    text: "Combustível, pneus, peças e multas ficam em controles separados e o custo total de cada placa nunca fecha.",
  },
  {
    icon: FileSpreadsheet,
    title: "Planilhas espalhadas",
    text: "Cada setor mantém sua própria planilha, com versões diferentes, sem histórico de alterações e sem acesso pelo celular.",
  },
  {
    icon: ChartColumn,
    title: "Falta de indicadores",
    text: "Sem consumo médio, CPK ou custo por km, as decisões de compra, troca e renovação da frota são tomadas no escuro.",
  },
];

const steps = [
  {
    title: "Cadastre a frota",
    text: "Veículos, composições, motoristas, filiais e usuários com perfis de acesso. Cada empresa trabalha em um ambiente isolado.",
  },
  {
    title: "Registre a operação",
    text: "Checklists pelo celular, abastecimentos, ordens de serviço, movimentações de pneus e multas lançados por quem está na operação.",
  },
  {
    title: "Receba alertas",
    text: "Vencimento de documentos e CNH, prazos de multas, preventivas por km e data, sulco no limite e consumo fora do padrão.",
  },
  {
    title: "Decida com indicadores",
    text: "Dashboard, custo por veículo, CPK, km/L e relatórios exportáveis em Excel e PDF para a gestão e o financeiro.",
  },
];

const benefits = [
  { icon: CircleDot, title: "CPK por pneu", text: "Custo por quilômetro de cada pneu, considerando compra, recapagens e consertos." },
  { icon: Bell, title: "Alertas de vencimento", text: "Documentos do veículo, CNH, prazos de multas e preventivas avisados com antecedência." },
  { icon: ClipboardCheck, title: "OS automática a partir do checklist", text: "Item reprovado na inspeção vira ordem de serviço para a manutenção." },
  { icon: WifiOff, title: "Funciona offline", text: "Checklist preenchido sem sinal e sincronizado quando a conexão volta." },
  { icon: Gauge, title: "Consumo e custo por km", text: "km/L calculado a cada abastecimento e comparado com o esperado do veículo." },
  { icon: Truck, title: "Custo total por veículo", text: "Combustível, manutenção, pneus e multas somados em uma única visão por placa." },
  { icon: FileSpreadsheet, title: "Relatórios em Excel e PDF", text: "Exportação pronta para enviar ao financeiro, à diretoria ou à auditoria." },
  { icon: Users, title: "Perfis de acesso", text: "Administrador, gestor de frota, financeiro, mecânico, motorista e operador com permissões próprias." },
];

const security = [
  { icon: Building2, title: "Dados isolados por empresa", text: "Cada empresa acessa somente os próprios registros, com isolamento aplicado diretamente no banco de dados." },
  { icon: Lock, title: "Criptografia", text: "Tráfego protegido por HTTPS e dados armazenados em infraestrutura com criptografia em repouso." },
  { icon: KeyRound, title: "Controle de acesso por perfil", text: "Permissões por módulo e por ação (visualizar, criar, editar, excluir) configuráveis pelo administrador." },
  { icon: History, title: "Trilha de auditoria", text: "Inclusões, alterações e exclusões registradas com usuário, data e valores anteriores." },
  { icon: DatabaseBackup, title: "Backups", text: "Cópias de segurança periódicas do banco de dados gerenciadas pela infraestrutura em nuvem." },
  { icon: ShieldCheck, title: "LGPD", text: "Coleta mínima de dados pessoais, finalidade definida e canal para o exercício dos direitos do titular." },
];

export default function HomePage() {
  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden bg-ink-950 pb-20 pt-[120px] text-white sm:pb-24 lg:pt-[150px]">
        <DarkBackdrop />
        <SpeedLines className="right-0 top-[96px] h-28 w-1/2 opacity-40" />
        <DiagonalAccent className="bottom-0 right-0 hidden h-[260px] w-[340px] opacity-80 lg:block" />
        <Container className="relative">
          <div className="grid items-center gap-14 lg:grid-cols-[0.95fr_1.15fr] lg:gap-10">
            <div className="animate-slide-up">
              <Eyebrow dark>Plataforma de gestão de frotas</Eyebrow>
              <h1 className="mt-6 text-[2.6rem] font-extrabold uppercase leading-[0.98] tracking-tight sm:text-6xl lg:text-[4.1rem]">
                Controle total
                <br />
                da sua frota.
                <span className="mt-2 block text-brand-600">Custo sob controle.</span>
              </h1>
              <p className="mt-7 max-w-xl text-base leading-relaxed text-ink-300 sm:text-lg">
                Pneus, multas, manutenção, checklist eletrônico e abastecimento em uma única plataforma. Informação
                centralizada para reduzir custos e tomar decisões com dados reais da operação.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <CtaLink href="/contato" arrow>
                  Solicitar demonstração
                </CtaLink>
                <CtaLink href="/demonstracao" variant="outlineDark">
                  Conhecer a plataforma
                </CtaLink>
              </div>
              <ul className="mt-10 grid max-w-lg grid-cols-1 gap-x-6 gap-y-2.5 text-sm text-ink-300 sm:grid-cols-2">
                {["Acesso pelo navegador e celular", "Checklist que funciona offline", "Alertas automáticos de prazos", "Dados isolados por empresa"].map(
                  (t) => (
                    <li key={t} className="flex items-center gap-2">
                      <Check className="size-4 shrink-0 text-brand-500" />
                      {t}
                    </li>
                  ),
                )}
              </ul>
            </div>
            <div className="relative animate-fade-in">
              <div aria-hidden className="absolute -inset-6 -skew-y-3 rounded-3xl bg-brand-600/10 blur-2xl" />
              <BrowserFrame src="/screens/dashboard.png" alt="Dashboard do sistema Tubarão Express" label="Dashboard" preload dark className="relative" />
              <PhoneFrame
                src="/screens/checklist-mobile.png"
                alt="Checklist eletrônico no celular"
                className="absolute -bottom-10 -left-4 hidden w-[150px] max-w-none rounded-[1.8rem] p-1.5 sm:block lg:-left-10"
              />
            </div>
          </div>
        </Container>
      </section>

      {/* FAIXA DE MÓDULOS */}
      <section aria-label="Módulos da plataforma" className="border-b border-ink-200 bg-white">
        <Container className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 py-6 sm:justify-between">
          {solutions.map((s, i) => (
            <Link key={s.slug} href={`/solucoes/${s.slug}`} className="group flex items-center gap-3 text-sm font-semibold text-ink-700 hover:text-ink-950">
              {i > 0 && <span aria-hidden className="hidden h-6 w-[2px] -skew-x-[20deg] bg-brand-600 sm:block" />}
              <s.icon className="size-5 text-ink-400 transition-colors group-hover:text-brand-600" />
              {s.name}
            </Link>
          ))}
        </Container>
      </section>

      {/* PROBLEMAS */}
      <section id="problemas" className="scroll-mt-20 bg-white py-20 sm:py-28">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow="Problemas que resolvemos"
              title="O que impede a frota de ter o custo sob controle"
              description="Na maioria das operações, as informações da frota existem, mas estão espalhadas. É aí que o dinheiro escapa."
            />
          </Reveal>
          <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-ink-200 bg-ink-200 sm:grid-cols-2 lg:grid-cols-3">
            {problems.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 80} className="bg-white">
                <div className="group relative h-full p-7 transition-colors hover:bg-ink-50 sm:p-8">
                  <span aria-hidden className="absolute left-0 top-8 h-8 w-[3px] bg-brand-600 opacity-0 transition-opacity group-hover:opacity-100" />
                  <p.icon className="size-6 text-brand-600" strokeWidth={1.75} />
                  <h3 className="mt-5 text-lg font-semibold text-ink-950">{p.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-600">{p.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* MÓDULOS */}
      <section id="solucoes" className="scroll-mt-20 bg-ink-50 py-20 sm:py-28">
        <Container>
          <Reveal className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <SectionHeading
              eyebrow="Soluções"
              title="Módulos integrados para cada frente da operação"
              description="Cada módulo resolve um problema específico e alimenta os mesmos indicadores: o que acontece no pneu, na oficina ou na bomba aparece no custo do veículo."
            />
          </Reveal>
          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {solutions.map((s, i) => (
              <Reveal key={s.slug} delay={(i % 3) * 80}>
                <Link
                  href={`/solucoes/${s.slug}`}
                  className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-ink-200 bg-white p-7 transition-all hover:-translate-y-0.5 hover:border-ink-300 hover:shadow-xl hover:shadow-ink-900/5"
                >
                  <span aria-hidden className="absolute -right-10 -top-10 h-24 w-10 rotate-[28deg] bg-brand-600 opacity-0 transition-opacity group-hover:opacity-100" />
                  <span className="grid size-11 place-items-center rounded-lg bg-ink-950 text-white transition-colors group-hover:bg-brand-600">
                    <s.icon className="size-5" />
                  </span>
                  <h3 className="mt-6 text-xl font-bold text-ink-950">{s.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">{s.metaDescription}</p>
                  <span className="mt-auto flex items-center gap-1.5 pt-6 text-sm font-semibold text-brand-700">
                    Conhecer o módulo
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </Reveal>
            ))}
            <Reveal delay={160}>
              <Link
                href="/demonstracao"
                className="group relative flex h-full flex-col overflow-hidden rounded-xl bg-ink-950 p-7 text-white transition-all hover:-translate-y-0.5"
              >
                <SpeedLines className="right-0 top-6 h-20 w-2/3 opacity-60" />
                <span className="relative grid size-11 place-items-center rounded-lg bg-brand-600">
                  <Layers className="size-5" />
                </span>
                <h3 className="relative mt-6 text-xl font-bold">Dashboard e relatórios</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-ink-300">
                  Visão consolidada de veículos, motoristas, custos e alertas, com relatórios por módulo e exportação para Excel e PDF.
                </p>
                <span className="relative mt-auto flex items-center gap-1.5 pt-6 text-sm font-semibold text-white">
                  Ver a plataforma
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* COMO FUNCIONA */}
      <section id="como-funciona" className="relative scroll-mt-20 overflow-hidden bg-ink-950 py-20 text-white sm:py-28">
        <DarkBackdrop />
        <Container className="relative">
          <Reveal>
            <SectionHeading
              dark
              eyebrow="Como funciona"
              title="Da implantação à decisão, em quatro etapas"
              description="A plataforma acompanha o ciclo da operação: cadastro, registro em campo, alertas e análise."
            />
          </Reveal>
          <ol className="mt-16 grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {steps.map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 100} className="relative">
                <div className="flex items-center gap-4">
                  <span className="font-display text-5xl font-extrabold italic leading-none text-brand-600">{String(i + 1).padStart(2, "0")}</span>
                  <span aria-hidden className="h-[2px] flex-1 bg-gradient-to-r from-white/25 to-transparent" />
                </div>
                <h3 className="mt-6 text-xl font-bold">{s.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-ink-400">{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </Container>
      </section>

      {/* BENEFÍCIOS */}
      <section id="beneficios" className="scroll-mt-20 bg-white py-20 sm:py-28">
        <Container className="grid gap-14 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <Reveal className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              eyebrow="Benefícios"
              title="Funcionalidades concretas, pensadas para a rotina da frota"
              description="Nada de promessas genéricas: veja o que a plataforma calcula, controla e avisa no dia a dia."
            />
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <CtaLink href="/contato" arrow>
                Solicitar demonstração
              </CtaLink>
            </div>
          </Reveal>
          <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
            {benefits.map((b, i) => (
              <Reveal key={b.title} delay={(i % 2) * 80} className="border-t border-ink-200 pt-6">
                <b.icon className="size-5 text-brand-600" />
                <h3 className="mt-4 text-lg font-semibold text-ink-950">{b.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{b.text}</p>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* CHECKLIST MOBILE */}
      <section className="relative overflow-hidden bg-ink-50 py-20 sm:py-28">
        <Container className="grid items-center gap-14 lg:grid-cols-2">
          <Reveal className="order-2 lg:order-1">
            <div className="relative mx-auto max-w-sm py-6">
              <div aria-hidden className="absolute inset-x-6 inset-y-0 -skew-x-[14deg] rounded-2xl bg-ink-950" />
              <div aria-hidden className="absolute inset-y-10 -right-2 w-4 -skew-x-[14deg] bg-brand-600" />
              <PhoneFrame src="/screens/checklist-mobile.png" alt="Checklist eletrônico de saída no celular" className="relative" />
            </div>
          </Reveal>
          <Reveal className="order-1 lg:order-2">
            <SectionHeading
              eyebrow="Checklist eletrônico"
              title="A inspeção acontece no celular do motorista"
              description="Checklist de saída e retorno com fotos, assinatura digital e funcionamento offline. O que é reprovado chega à manutenção como ordem de serviço."
            />
            <ul className="mt-8 space-y-3.5">
              {[
                "Modelos de checklist por tipo de veículo",
                "Foto anexada ao item não conforme",
                "Assinatura do motorista na tela",
                "Sincronização automática quando o sinal volta",
              ].map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-ink-700">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-9">
              <CtaLink href="/solucoes/checklist" variant="dark" arrow>
                Conhecer o checklist eletrônico
              </CtaLink>
            </div>
          </Reveal>
        </Container>
      </section>

      {/* TELAS */}
      <section id="telas" className="scroll-mt-20 bg-white py-20 sm:py-28">
        <Container>
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Telas reais do sistema"
              title="Veja como a plataforma funciona por dentro"
              description="Imagens capturadas da própria plataforma, sem montagens."
            />
          </Reveal>
          <Reveal className="mt-12">
            <ScreensGallery />
          </Reveal>
        </Container>
      </section>

      {/* SEGURANÇA */}
      <section id="seguranca" className="relative scroll-mt-20 overflow-hidden bg-ink-950 py-20 text-white sm:py-28">
        <DarkBackdrop />
        <SpeedLines className="right-0 top-16 h-40 w-1/3 opacity-40" />
        <Container className="relative">
          <Reveal>
            <SectionHeading
              dark
              eyebrow="Segurança e LGPD"
              title="Os dados da sua frota protegidos desde a arquitetura"
              description="A plataforma é multiempresa: o isolamento entre clientes, o controle de acesso e o registro de alterações são parte da base do sistema."
            />
          </Reveal>
          <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
            {security.map((s, i) => (
              <Reveal key={s.title} delay={(i % 3) * 80} className="bg-ink-950">
                <div className="h-full p-7 sm:p-8">
                  <s.icon className="size-6 text-brand-500" strokeWidth={1.75} />
                  <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-400">{s.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-8 text-sm text-ink-400">
            Saiba como tratamos dados pessoais na nossa{" "}
            <Link href="/privacidade" className="font-medium text-white underline underline-offset-4 hover:text-brand-400">
              política de privacidade
            </Link>
            .
          </p>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
