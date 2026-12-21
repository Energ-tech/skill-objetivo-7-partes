import Image from "next/image";
import Link from "next/link";
import { Mail } from "lucide-react";
import { env } from "@/lib/env";
import { solutions } from "./solutions";
import { whatsappDisplay, whatsappHref } from "./contact";
import { WhatsAppIcon } from "./whatsapp-button";
import { Container } from "./ui";

export function SiteFooter() {
  const wa = whatsappHref();
  const year = new Date().getFullYear();
  return (
    <footer className="relative overflow-hidden bg-ink-950 text-ink-300">
      <div aria-hidden className="h-[3px] w-full bg-gradient-to-r from-brand-600 via-brand-600 to-brand-900" />
      <Container className="grid gap-12 py-16 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Image src="/brand/logo-wordmark-sm.png" alt="Tubarão Express" width={800} height={200} className="h-12 w-48" />
          <p className="mt-5 text-sm leading-relaxed text-ink-400">
            Gestão e controle operacional de frotas. Pneus, multas, manutenção, checklist eletrônico e abastecimento em uma única plataforma.
          </p>
          <div className="mt-6 space-y-2.5 text-sm">
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 text-ink-200 hover:text-white">
                <WhatsAppIcon className="size-4 text-ink-400" />
                {whatsappDisplay()}
              </a>
            )}
            {env.contactEmail && (
              <a href={`mailto:${env.contactEmail}`} className="flex items-center gap-2.5 text-ink-200 hover:text-white">
                <Mail className="size-4 text-ink-400" />
                {env.contactEmail}
              </a>
            )}
          </div>
        </div>

        <FooterCol title="Soluções" links={solutions.map((s) => ({ href: `/solucoes/${s.slug}`, label: s.name }))} />
        <FooterCol
          title="Empresa"
          links={[
            { href: "/sobre", label: "Sobre a Tubarão Express" },
            { href: "/demonstracao", label: "Demonstração" },
            { href: "/#beneficios", label: "Benefícios" },
            { href: "/#seguranca", label: "Segurança e LGPD" },
            { href: "/contato", label: "Contato" },
          ]}
        />
        <FooterCol
          title="Acesso"
          links={[
            { href: "/login", label: "Acessar sistema" },
            { href: "/cadastro", label: "Criar conta" },
            { href: "/contato", label: "Solicitar demonstração" },
            { href: "/privacidade", label: "Privacidade e termos" },
          ]}
        />
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-3 py-6 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} Tubarão Express. Todos os direitos reservados.</p>
          <p>
            Tratamos dados pessoais conforme a LGPD (Lei 13.709/2018).{" "}
            <Link href="/privacidade" className="text-ink-300 underline-offset-4 hover:text-white hover:underline">
              Política de privacidade
            </Link>
          </p>
        </Container>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white">{title}</p>
      <ul className="mt-5 space-y-3 text-sm">
        {links.map((l) => (
          <li key={l.href + l.label}>
            <Link href={l.href} className="text-ink-400 transition-colors hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
