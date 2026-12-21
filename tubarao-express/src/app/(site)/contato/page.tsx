import { ArrowUpRight, Mail } from "lucide-react";
import { env } from "@/lib/env";
import { PageHero } from "@/components/site/blocks";
import { whatsappDisplay, whatsappHref } from "@/components/site/contact";
import { pageMetadata } from "@/components/site/metadata";
import { Container } from "@/components/site/ui";
import { WhatsAppIcon } from "@/components/site/whatsapp-button";
import { ContactForm } from "./contact-form";

export const metadata = pageMetadata({
  title: "Contato",
  description: "Solicite uma demonstração da plataforma de gestão de frotas Tubarão Express ou fale com a nossa equipe.",
  path: "/contato",
});

const next = [
  { title: "Retorno da equipe", text: "Entramos em contato para entender sua operação: tamanho da frota, tipo de veículos e controles atuais." },
  { title: "Apresentação", text: "Mostramos a plataforma com foco nos módulos que mais importam para você." },
  { title: "Implantação", text: "Orientamos o cadastro inicial da frota, dos usuários e dos perfis de acesso." },
];

export default function ContactPage() {
  const wa = whatsappHref();
  return (
    <>
      <PageHero
        eyebrow="Contato"
        title="Solicite uma demonstração"
        description="Preencha o formulário e nossa equipe retorna para apresentar a plataforma aplicada à realidade da sua frota."
        crumbs={[{ label: "Contato" }]}
      />

      <section className="bg-ink-50 py-16 sm:py-20">
        <Container className="grid items-start gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:gap-10">
          <div className="rounded-xl border border-ink-200 bg-white p-6 shadow-sm sm:p-9">
            <h2 className="text-2xl font-bold text-ink-950">Fale com um especialista</h2>
            <p className="mb-7 mt-1.5 text-sm text-ink-500">Responda em poucos minutos. Usamos os dados apenas para retornar o contato.</p>
            <ContactForm />
          </div>

          <aside className="space-y-5">
            {(wa || env.contactEmail) && (
              <div className="rounded-xl bg-ink-950 p-6 text-white sm:p-7">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">Atendimento direto</p>
                <div className="mt-5 space-y-3">
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-4 rounded-lg border border-white/10 p-4 transition-colors hover:border-white/25 hover:bg-white/5"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#1fa855]">
                        <WhatsAppIcon className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-ink-400">WhatsApp</span>
                        <span className="block truncate text-sm font-semibold">{whatsappDisplay()}</span>
                      </span>
                      <ArrowUpRight className="size-4 text-ink-500 group-hover:text-white" />
                    </a>
                  )}
                  {env.contactEmail && (
                    <a
                      href={`mailto:${env.contactEmail}`}
                      className="group flex items-center gap-4 rounded-lg border border-white/10 p-4 transition-colors hover:border-white/25 hover:bg-white/5"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand-600">
                        <Mail className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-ink-400">E-mail</span>
                        <span className="block truncate text-sm font-semibold">{env.contactEmail}</span>
                      </span>
                      <ArrowUpRight className="size-4 text-ink-500 group-hover:text-white" />
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-ink-200 bg-white p-6 sm:p-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500">Como funciona</p>
              <ol className="mt-5 space-y-5">
                {next.map((n, i) => (
                  <li key={n.title} className="flex gap-4">
                    <span className="font-display text-2xl font-extrabold italic leading-none text-brand-600">{i + 1}</span>
                    <span>
                      <span className="block text-sm font-semibold text-ink-950">{n.title}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-ink-600">{n.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </Container>
      </section>
    </>
  );
}
