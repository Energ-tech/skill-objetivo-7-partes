# Tubarão Express — Sistema de Gestão de Frotas

Plataforma SaaS multiempresa para gestão de frotas: veículos e composições, pneus (CPK, sulco, recapagens),
multas (prazos, indicação de condutor, painel financeiro), manutenção (OS, preventivas por km/data),
checklist eletrônico com funcionamento offline, abastecimento (km/L, custo/km, divergências), dashboard,
relatórios Excel/PDF, usuários e permissões por perfil, auditoria e site institucional.

## Arquitetura

| Camada | Tecnologia |
| --- | --- |
| Frontend + backend | Next.js 16 (App Router, Server Components, Server Actions, Route Handlers), React 19, TypeScript, Tailwind CSS 4 |
| Banco | PostgreSQL (Supabase) com Row Level Security em todas as tabelas |
| Autenticação | Supabase Auth (e-mail/senha, recuperação de senha, convites) com sessão em cookies (`@supabase/ssr`) |
| Arquivos | Supabase Storage (buckets privados `documents` e `photos`, pasta raiz = empresa, URLs assinadas) |
| Hospedagem | Vercel (aplicação) + Supabase (banco, auth, storage) |
| Rotinas | `pg_cron` no Supabase (alertas a cada hora) e Vercel Cron diário em `/api/cron/alerts` |

**Multiempresa (multi-tenant):** cada registro tem `company_id`. As políticas RLS usam `current_company_id()` e
`has_permission(módulo, ação)`, então o isolamento entre empresas e as permissões valem no próprio banco,
mesmo que alguém tente acessar a API diretamente. O servidor também valida tudo com Zod antes de gravar.

**Perfis:** Administrador, Gestor de frota, Financeiro, Mecânico, Motorista e Operador. A matriz
módulo × ação (visualizar, cadastrar, editar, excluir) é editável por empresa em *Configurações › Permissões*.
Motoristas veem apenas checklists, abastecimentos e veículos, e só os próprios registros.

**Auditoria:** triggers gravam em `audit_logs` toda inclusão, alteração (com campos alterados) e exclusão,
além de login, logout e exportações. Cada tela de detalhe mostra o histórico do registro.

**Automações (banco):**
- checklist com item reprovado → abre OS corretiva automaticamente (urgente se o item for crítico);
- abastecimento → calcula km/L e custo/km, detecta divergências (consumo fora do padrão, litros acima do tanque,
  hodômetro regressivo, valor divergente, abastecimentos muito próximos) e gera alerta;
- OS aberta → veículo "em manutenção"; OS concluída → atualiza o plano preventivo, o hodômetro e resolve alertas;
- `refresh_alerts()` → multas vencendo/vencidas, prazo de indicação, preventivas por km/data, OS atrasadas,
  pneus no limite de sulco, desgaste irregular, pressão fora do padrão, documentos e CNH vencendo.

Detalhes de código e padrões: [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md).

## Estrutura

```
supabase/migrations/   esquema completo (tabelas, RLS, triggers, views, alertas, storage, cron)
scripts/seed-demo.mjs  cria a empresa de DEMONSTRAÇÃO (dados fictícios, claramente identificada)
src/app/(site)/        site institucional (início, soluções, sobre, demonstração, contato, privacidade)
src/app/(auth)/        login, cadastro da empresa, onboarding, recuperação de senha
src/app/app/           sistema (dashboard, veículos, motoristas, pneus, manutenção, checklists, abastecimento, multas, relatórios, configurações)
src/app/api/           checklists offline (sync), relatórios (xlsx/pdf), cron de alertas
src/lib/integrations/  contratos para integrações futuras (DETRAN, PRF, DNIT, ANTT, SNE, WhatsApp, IA)
```

## Rodando localmente

```bash
cd tubarao-express
npm install
cp .env.example .env.local   # preencha com as chaves do seu projeto Supabase
npm run dev                  # http://localhost:3000
npm run typecheck && npm run lint && npm run build
```

## Publicação (passo a passo)

### 1. Supabase (crie dois projetos: `tubarao-staging` e `tubarao-production`)
1. Em cada projeto, aplique as migrações em ordem (`supabase/migrations/*.sql`):
   - com a CLI: `supabase link --project-ref <ref>` e `supabase db push`; ou
   - pelo SQL Editor, colando os arquivos na ordem do nome.
2. *Authentication › URL Configuration*: **Site URL** = URL da Vercel do ambiente e, em **Redirect URLs**,
   `https://<dominio>/auth/callback`.
3. *Authentication › Providers › Email*: mantenha a confirmação de e-mail ligada em produção e configure um SMTP
   próprio (*Authentication › SMTP*) para não esbarrar no limite de envio do Supabase.
4. *Database › Extensions*: habilite `pg_cron` (a migração 003 agenda `refresh_alerts` a cada hora; se a extensão
   não estiver disponível, o Vercel Cron diário cobre).
5. Os buckets `documents` e `photos` e suas políticas são criados pela migração 003.

### 2. Vercel
1. *Add New › Project* → importe este repositório e defina **Root Directory = `tubarao-express`**.
2. Variáveis de ambiente (veja `.env.example`), separadas por ambiente:
   - **Production** → chaves do projeto `tubarao-production`, `NEXT_PUBLIC_APP_ENV=production`;
   - **Preview** → chaves do projeto `tubarao-staging`, `NEXT_PUBLIC_APP_ENV=staging` (exibe a faixa "AMBIENTE DE TESTES").
   - `SUPABASE_SERVICE_ROLE_KEY` e `CRON_SECRET` são apenas do servidor (nunca use prefixo `NEXT_PUBLIC_`).
3. Deploy. O `vercel.json` define a região `gru1` (São Paulo) e o cron diário de alertas.

### 3. Primeiro acesso
- Acesse `/cadastro`, crie a empresa e o administrador. Depois cadastre unidades, usuários e permissões em *Configurações*.
- Ambiente de demonstração (opcional, de preferência no projeto de staging):
  `DEMO_PASSWORD='...' npm run seed:demo` e defina `NEXT_PUBLIC_DEMO_EMAIL`/`NEXT_PUBLIC_DEMO_PASSWORD` para a página `/demonstracao`.

## Segurança e LGPD
- Nenhuma credencial no código: tudo via variáveis de ambiente (`.env*` está no `.gitignore`, exceto o exemplo).
- RLS em todas as tabelas, chave service role usada só no servidor e após checagem de permissão.
- Cabeçalhos de segurança (HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy).
- Senhas com no mínimo 8 caracteres, letras e números; recuperação sem revelar se o e-mail existe.
- Usuário pode exportar seus dados (*Meu perfil*); política de privacidade em `/privacidade`; consentimento no cadastro e no contato.
- **Backup:** o Supabase faz backup diário automático (planos pagos) e oferece PITR (recuperação a um ponto no tempo)
  como adicional. Recomenda-se o plano Pro com PITR em produção, além de exportações periódicas (`pg_dump`) guardadas
  fora do Supabase e testes de restauração no projeto de staging.

## Integrações externas (preparadas, não simuladas)
| Integração | O que falta |
| --- | --- |
| DETRAN (por UF), SENATRAN/SNE, PRF, DNIT, ANTT | Convênio/credenciais oficiais de cada órgão (em geral com certificado digital e-CNPJ). A arquitetura está em `src/lib/integrations/` e a tela *Configurações › Integrações* mostra o status. |
| WhatsApp (Meta Cloud API) | Conta Business verificada, `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_ID`. |
| IA (Anthropic Claude) | `ANTHROPIC_API_KEY`. |
