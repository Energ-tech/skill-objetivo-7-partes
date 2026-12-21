import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { CtaLink, Container, DarkBackdrop, DiagonalAccent, Eyebrow, SpeedLines } from "./ui";
import { Reveal } from "./reveal";

/** Hero escuro para páginas internas. */
export function PageHero({
  eyebrow,
  title,
  description,
  crumbs,
  children,
  aside,
}: {
  eyebrow: string;
  title: ReactNode;
  description: ReactNode;
  crumbs: { href?: string; label: string }[];
  children?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-ink-950 pb-16 pt-[120px] text-white sm:pb-20 lg:pt-[136px]">
      <DarkBackdrop />
      <SpeedLines className="right-0 top-24 h-40 w-[45%] opacity-60" />
      <Container className="relative">
        <nav aria-label="Trilha de navegação" className="mb-8 flex flex-wrap items-center gap-1.5 text-xs text-ink-400">
          <Link href="/" className="hover:text-white">
            Início
          </Link>
          {crumbs.map((c) => (
            <span key={c.label} className="flex items-center gap-1.5">
              <ChevronRight className="size-3" aria-hidden />
              {c.href ? (
                <Link href={c.href} className="hover:text-white">
                  {c.label}
                </Link>
              ) : (
                <span className="text-ink-200" aria-current="page">
                  {c.label}
                </span>
              )}
            </span>
          ))}
        </nav>
        <div className={aside ? "grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]" : undefined}>
          <div className="max-w-3xl animate-slide-up">
            <Eyebrow dark>{eyebrow}</Eyebrow>
            <h1 className="mt-5 text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-[3.4rem]">{title}</h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink-300 sm:text-lg">{description}</p>
            {children && <div className="mt-9 flex flex-col gap-3 sm:flex-row">{children}</div>}
          </div>
          {aside && <div className="relative animate-fade-in">{aside}</div>}
        </div>
      </Container>
    </section>
  );
}

/** Chamada final com faixa diagonal vermelha. */
export function CtaBand({
  title = "Coloque a gestão da sua frota em um só lugar",
  description = "Agende uma apresentação com nossa equipe e veja a plataforma funcionando com a realidade da sua operação.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <section className="bg-white py-20 sm:py-24">
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-2xl bg-ink-950 px-6 py-14 sm:px-12 lg:px-16">
            <DiagonalAccent className="inset-y-0 right-0 hidden w-1/2 opacity-90 lg:block" />
            <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
              <div className="max-w-2xl">
                <Eyebrow dark>Próximo passo</Eyebrow>
                <h2 className="mt-4 text-3xl font-bold leading-tight text-white sm:text-4xl">{title}</h2>
                <p className="mt-4 text-base leading-relaxed text-ink-300">{description}</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <CtaLink href="/contato" arrow>
                  Solicitar demonstração
                </CtaLink>
                <CtaLink href="/demonstracao" variant="light">
                  Ver a plataforma
                </CtaLink>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
