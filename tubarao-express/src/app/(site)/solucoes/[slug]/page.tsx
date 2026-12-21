import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, Info } from "lucide-react";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { BrowserFrame, PhoneFrame } from "@/components/site/frames";
import { pageMetadata } from "@/components/site/metadata";
import { Reveal } from "@/components/site/reveal";
import { getSolution, solutions } from "@/components/site/solutions";
import { Container, CtaLink, SectionHeading } from "@/components/site/ui";

export const dynamicParams = false;

export function generateStaticParams() {
  return solutions.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/solucoes/[slug]">) {
  const { slug } = await params;
  const s = getSolution(slug);
  if (!s) return {};
  return pageMetadata({ title: s.name, description: s.metaDescription, path: `/solucoes/${s.slug}` });
}

export default async function SolutionPage({ params }: PageProps<"/solucoes/[slug]">) {
  const { slug } = await params;
  const s = getSolution(slug);
  if (!s) notFound();
  const others = solutions.filter((o) => o.slug !== s.slug);

  return (
    <>
      <PageHero
        eyebrow={s.eyebrow}
        title={s.title}
        description={s.intro}
        crumbs={[{ href: "/#solucoes", label: "Soluções" }, { label: s.menuLabel }]}
        aside={
          s.screen.mobile ? (
            <PhoneFrame src={s.screen.src} alt={s.screen.alt} preload className="max-w-[260px]" />
          ) : (
            <BrowserFrame src={s.screen.src} alt={s.screen.alt} label={s.screen.label} preload dark />
          )
        }
      >
        <CtaLink href="/contato" arrow>
          Solicitar demonstração
        </CtaLink>
        <CtaLink href="/demonstracao" variant="outlineDark">
          Ver a plataforma
        </CtaLink>
      </PageHero>

      <section className="bg-white py-20 sm:py-28">
        <Container>
          <Reveal>
            <SectionHeading
              eyebrow="Funcionalidades"
              title={`O que o módulo de ${s.menuLabel.toLowerCase()} faz`}
              description="Recursos disponíveis na plataforma, integrados ao cadastro de veículos, motoristas e aos indicadores de custo."
            />
          </Reveal>
          <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-ink-200 bg-ink-200 sm:grid-cols-2 lg:grid-cols-3">
            {s.features.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 70} className="bg-white">
                <div className="h-full p-7">
                  <span className="font-display text-sm font-bold italic text-brand-600">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="mt-3 text-lg font-semibold text-ink-950">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">{f.description}</p>
                </div>
              </Reveal>
            ))}
            <FeatureFiller count={s.features.length} />
          </div>

          {s.notice && (
            <Reveal className="mt-10">
              <div className="flex gap-4 rounded-xl border border-ink-200 bg-ink-50 p-6 sm:p-7">
                <Info className="mt-0.5 size-5 shrink-0 text-brand-600" />
                <div>
                  <h3 className="text-base font-semibold text-ink-950">{s.notice.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">{s.notice.text}</p>
                </div>
              </div>
            </Reveal>
          )}
        </Container>
      </section>

      <section className="bg-ink-50 py-20 sm:py-24">
        <Container className="grid items-start gap-12 lg:grid-cols-2">
          <Reveal>
            <SectionHeading eyebrow="Resultado" title={s.outcomesTitle} />
            <ul className="mt-8 space-y-4">
              {s.outcomes.map((o) => (
                <li key={o} className="flex items-start gap-3 text-base leading-relaxed text-ink-700">
                  <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {o}
                </li>
              ))}
            </ul>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <CtaLink href="/contato" arrow>
                Falar com um especialista
              </CtaLink>
              <CtaLink href="/login" variant="outline">
                Acessar sistema
              </CtaLink>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500">Outras soluções</p>
            <ul className="mt-4 divide-y divide-ink-200 overflow-hidden rounded-xl border border-ink-200 bg-white">
              {others.map((o) => (
                <li key={o.slug}>
                  <Link href={`/solucoes/${o.slug}`} className="group flex items-center gap-4 p-5 transition-colors hover:bg-ink-50">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink-950 text-white transition-colors group-hover:bg-brand-600">
                      <o.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink-950">{o.name}</span>
                      <span className="block text-xs text-ink-500">{o.menuDescription}</span>
                    </span>
                    <ArrowRight className="size-4 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>
        </Container>
      </section>

      <CtaBand title={`Veja o módulo de ${s.menuLabel.toLowerCase()} funcionando na sua operação`} />
    </>
  );
}

/** Completa a última linha da grade com uma chamada, evitando células vazias. */
function FeatureFiller({ count }: { count: number }) {
  const lgRest = (3 - (count % 3)) % 3;
  const smOdd = count % 2 === 1;
  if (!lgRest && !smOdd) return null;
  const cls = [
    "relative flex-col justify-center overflow-hidden bg-ink-950 p-7 text-white",
    smOdd ? "flex sm:flex" : "hidden sm:hidden",
    lgRest ? "lg:flex" : "lg:hidden",
    lgRest === 2 ? "lg:col-span-2" : "",
  ].join(" ");
  return (
    <div className={cls}>
      <span aria-hidden className="absolute -right-6 top-0 h-full w-10 -skew-x-[28deg] bg-brand-600" />
      <p className="relative font-display text-lg font-semibold">Quer ver na prática?</p>
      <p className="relative mt-2 max-w-xs text-sm leading-relaxed text-ink-300">
        Agende uma apresentação e veja o módulo funcionando com a realidade da sua frota.
      </p>
      <Link href="/contato" className="relative mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-brand-400">
        Solicitar demonstração <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}
