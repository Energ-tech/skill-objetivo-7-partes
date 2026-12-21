import type { ReactNode } from "react";
import { env } from "@/lib/env";
import { PageHero } from "@/components/site/blocks";
import { pageMetadata } from "@/components/site/metadata";
import { Container } from "@/components/site/ui";

export const metadata = pageMetadata({
  title: "Política de privacidade e termos de uso",
  description:
    "Como a Tubarão Express coleta, utiliza, armazena e protege dados pessoais, em conformidade com a Lei Geral de Proteção de Dados (LGPD).",
  path: "/privacidade",
});

const UPDATED_AT = "21 de dezembro de 2026";

export default function PrivacyPage() {
  const email = env.contactEmail;
  const contact = email ? (
    <a href={`mailto:${email}`} className="font-medium text-brand-700 underline underline-offset-2">
      {email}
    </a>
  ) : (
    <a href="/contato" className="font-medium text-brand-700 underline underline-offset-2">
      página de contato
    </a>
  );

  const sections: { id: string; title: string; body: ReactNode }[] = [
    {
      id: "abrangencia",
      title: "1. Abrangência",
      body: (
        <>
          <p>
            Esta política descreve como a Tubarão Express trata dados pessoais no site institucional e na plataforma de
            gestão de frotas oferecida como serviço (SaaS), em conformidade com a Lei nº 13.709/2018 (Lei Geral de
            Proteção de Dados Pessoais — LGPD).
          </p>
          <p>
            Na plataforma, a empresa cliente que contrata o serviço é a <strong>controladora</strong> dos dados de seus
            colaboradores, motoristas e veículos que cadastra. A Tubarão Express atua como <strong>operadora</strong>,
            tratando esses dados conforme as instruções do cliente e para a prestação do serviço. No site institucional e
            no relacionamento comercial, a Tubarão Express é a controladora.
          </p>
        </>
      ),
    },
    {
      id: "dados",
      title: "2. Dados coletados",
      body: (
        <ul>
          <li>
            <strong>Formulário de contato:</strong> nome, e-mail, telefone/WhatsApp, empresa, tamanho da frota e a
            mensagem enviada.
          </li>
          <li>
            <strong>Conta de acesso:</strong> nome, e-mail, telefone, empresa, filial, perfil de acesso e senha (armazenada
            de forma criptografada, sem acesso em texto puro).
          </li>
          <li>
            <strong>Dados operacionais cadastrados pelo cliente:</strong> informações de veículos, motoristas (como nome,
            CPF, CNH e validade), multas, manutenções, checklists (incluindo fotos e assinatura), abastecimentos e
            documentos anexados.
          </li>
          <li>
            <strong>Registros técnicos:</strong> data, hora e autor de inclusões e alterações (trilha de auditoria), além
            de registros de acesso necessários à segurança e ao funcionamento do serviço.
          </li>
        </ul>
      ),
    },
    {
      id: "finalidade",
      title: "3. Finalidade e base legal",
      body: (
        <ul>
          <li>
            <strong>Responder contatos e apresentar a plataforma</strong> — com base no consentimento do titular
            (art. 7º, I) e em procedimentos preliminares a contrato (art. 7º, V).
          </li>
          <li>
            <strong>Prestar o serviço contratado</strong> — execução de contrato (art. 7º, V).
          </li>
          <li>
            <strong>Cumprir obrigações legais e regulatórias</strong>, como a guarda de registros de acesso prevista no
            Marco Civil da Internet — obrigação legal (art. 7º, II).
          </li>
          <li>
            <strong>Garantir a segurança da plataforma</strong>, prevenir fraudes e manter a trilha de auditoria —
            legítimo interesse (art. 7º, IX), sempre respeitando os direitos do titular.
          </li>
        </ul>
      ),
    },
    {
      id: "compartilhamento",
      title: "4. Compartilhamento",
      body: (
        <>
          <p>A Tubarão Express não vende dados pessoais. Os dados podem ser compartilhados apenas com:</p>
          <ul>
            <li>
              <strong>Fornecedores de infraestrutura que atuam como operadores</strong>, como Supabase (banco de dados,
              autenticação e armazenamento de arquivos) e Vercel (hospedagem da aplicação), contratados para viabilizar o
              serviço e sujeitos a obrigações de confidencialidade e segurança. Esses fornecedores podem processar dados
              fora do Brasil, observadas as regras de transferência internacional da LGPD.
            </li>
            <li>
              <strong>Órgãos públicos</strong>, quando houver obrigação legal ou ordem de autoridade competente.
            </li>
            <li>
              <strong>Integrações habilitadas pelo cliente</strong>, como consultas a órgãos de trânsito, somente quando
              configuradas pela empresa cliente com suas próprias credenciais.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "retencao",
      title: "5. Retenção",
      body: (
        <>
          <p>
            Dados de contato comercial são mantidos pelo tempo necessário para o atendimento e o relacionamento, ou até o
            pedido de exclusão pelo titular. Dados da plataforma são mantidos enquanto durar o contrato com a empresa
            cliente; após o encerramento, são excluídos ou anonimizados em prazo razoável, ressalvada a guarda exigida
            por lei ou necessária ao exercício regular de direitos.
          </p>
        </>
      ),
    },
    {
      id: "direitos",
      title: "6. Direitos do titular",
      body: (
        <>
          <p>Nos termos do art. 18 da LGPD, o titular pode solicitar a qualquer momento:</p>
          <ul>
            <li>confirmação da existência de tratamento e acesso aos dados;</li>
            <li>correção de dados incompletos, inexatos ou desatualizados;</li>
            <li>anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade;</li>
            <li>portabilidade, informação sobre compartilhamentos e revogação do consentimento;</li>
            <li>eliminação dos dados tratados com base no consentimento.</li>
          </ul>
          <p>
            Quando os dados tiverem sido cadastrados por uma empresa cliente na plataforma, a solicitação será
            encaminhada a essa empresa, que é a controladora responsável por respondê-la.
          </p>
        </>
      ),
    },
    {
      id: "seguranca",
      title: "7. Segurança",
      body: (
        <p>
          Adotamos medidas técnicas e administrativas para proteger os dados: comunicação criptografada (HTTPS),
          isolamento de dados entre empresas aplicado no banco de dados, controle de acesso por perfil e por módulo,
          senhas armazenadas com algoritmos de hash, trilha de auditoria das alterações e cópias de segurança. Nenhum
          sistema é totalmente imune a incidentes; caso ocorra um incidente relevante, os afetados e a Autoridade Nacional
          de Proteção de Dados (ANPD) serão comunicados conforme a legislação.
        </p>
      ),
    },
    {
      id: "cookies",
      title: "8. Cookies",
      body: (
        <p>
          Utilizamos cookies estritamente necessários para manter a sessão autenticada e a segurança da plataforma. O
          site institucional não utiliza cookies de publicidade.
        </p>
      ),
    },
    {
      id: "termos",
      title: "9. Termos de uso",
      body: (
        <ul>
          <li>O acesso à plataforma é pessoal; cada usuário é responsável pela guarda de sua senha.</li>
          <li>
            A empresa cliente é responsável pela veracidade dos dados que cadastra e por ter base legal para tratar os
            dados de seus colaboradores e motoristas.
          </li>
          <li>
            É proibido utilizar a plataforma para fins ilícitos, tentar acessar dados de outras empresas ou comprometer a
            segurança do serviço.
          </li>
          <li>
            Consultas automáticas a órgãos externos (como DETRAN, PRF, DNIT, ANTT ou SNE) dependem de convênios e
            credenciais desses órgãos e só funcionam quando habilitadas.
          </li>
          <li>O ambiente de demonstração contém apenas dados fictícios e não deve receber informações reais.</li>
        </ul>
      ),
    },
    {
      id: "encarregado",
      title: "10. Encarregado e contato",
      body: (
        <p>
          Dúvidas, solicitações de titulares e comunicações sobre proteção de dados podem ser enviadas ao encarregado
          pelo tratamento de dados pessoais (DPO) da Tubarão Express pelo e-mail {contact}. Esta política pode ser
          atualizada; a versão vigente estará sempre disponível nesta página.
        </p>
      ),
    },
  ];

  return (
    <>
      <PageHero
        eyebrow="Privacidade e LGPD"
        title="Política de privacidade e termos de uso"
        description="Transparência sobre quais dados tratamos, por que tratamos e como você pode exercer seus direitos."
        crumbs={[{ label: "Privacidade" }]}
      />
      <section className="bg-white py-16 sm:py-20">
        <Container className="grid gap-12 lg:grid-cols-[240px_1fr]">
          <nav aria-label="Seções da política" className="lg:sticky lg:top-28 lg:self-start">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500">Nesta página</p>
            <ul className="mt-4 space-y-2 border-l border-ink-200 text-sm">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="-ml-px block border-l border-transparent pl-4 text-ink-600 hover:border-brand-600 hover:text-ink-950">
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <article className="max-w-3xl">
            <p className="text-sm text-ink-500">Última atualização: {UPDATED_AT}</p>
            {sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-28 border-b border-ink-100 py-8 last:border-0">
                <h2 className="text-2xl font-bold text-ink-950">{s.title}</h2>
                <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-ink-700 [&_li]:pl-1 [&_strong]:text-ink-900 [&_ul]:list-disc [&_ul]:space-y-2.5 [&_ul]:pl-5">
                  {s.body}
                </div>
              </section>
            ))}
          </article>
        </Container>
      </section>
    </>
  );
}
