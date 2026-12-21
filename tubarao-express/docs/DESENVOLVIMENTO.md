# Guia de desenvolvimento — Tubarão Express

## Stack
- Next.js 16 (App Router, Turbopack, `proxy.ts` no lugar de middleware), React 19, TypeScript estrito, Tailwind CSS v4.
- Supabase: PostgreSQL + Auth + Storage, com RLS em todas as tabelas.
- Validação com Zod 4 nas Server Actions. Gráficos com Recharts. Excel com ExcelJS, PDF com jsPDF + autotable.

> Next 16: `params` e `searchParams` são Promises (`await params`). Tipos de página: `PageProps<"/app/rota/[id]">`, layouts: `LayoutProps<"/app">`. Rode `npx next typegen` após criar rotas.

## Estrutura
```
supabase/migrations/       SQL versionado (núcleo, frota, analytics/alertas/storage)
src/proxy.ts               renova sessão e protege /app
src/lib/auth.ts            getSession(), requireSession(), requirePermission(module, action), can()
src/lib/actions.ts         withPermission(), formToObject(), valuesOf(), zodErrors(), dbErrorMessage(), helpers zod (zRequired, zNumber, zDate...)
src/lib/labels.ts          rótulos PT-BR dos enums + options()
src/lib/format.ts          cn(), fmtMoney, fmtKm, fmtDate, fmtDateTime, formatPlate, normalizePlate, todayISO, toLocalInput, fromLocalInput
src/lib/options.ts         getVehicleOptions(), getDriverOptions(), getBranchOptions(), getUserOptions()
src/lib/storage/*          anexos (Storage) com URLs assinadas
src/components/ui/*        Button/ButtonLink, Card/CardHeader/CardBody, Badge/StatusBadge, PageHeader, EmptyState, StatCard,
                           ActionForm/Input/Select/Textarea/FormSection/FormActions/SubmitButton, DialogForm, ConfirmAction,
                           Table/Pagination, FilterBar/FilterSelect, Tabs, DetailList
src/components/app/*       AppShell/Sidebar, Attachments (upload + lista), AuditTrail (histórico de alterações)
src/app/app/*              área logada (uma pasta por módulo)
src/app/(auth)/*           login, cadastro, onboarding, recuperação de senha
```

## Padrão de um módulo (veja `src/app/app/veiculos` como referência)
1. `actions.ts` com `"use server"`: cada action usa `withPermission(module, action, async (session) => {...})`,
   valida com Zod (`schema.safeParse(formToObject(fd))`), devolve `{ ok:false, errors, values }` em erro de validação,
   grava com `createClient()` (sessão do usuário → RLS aplicado), sempre preenchendo `company_id: session.company.id` no insert,
   chama `revalidatePath` e retorna `{ ok:true, message, redirectTo? }`.
2. Páginas server components chamam `requirePermission(module, "view"|"create"|"edit")` e consultam o Supabase direto.
3. Formulários são client components com `<ActionForm action={...} defaults={...}>` + campos `Input/Select/Textarea` pelo `name`.
   Para editar use `action={updateX.bind(null, id)}`.
4. Listas: `FilterBar` (GET), `Table`, `Pagination`, `EmptyState` com orientação para o primeiro cadastro.
5. Exclusões/ações destrutivas: `ConfirmAction` com action ligada por `.bind`.
6. Detalhes: `Tabs` por `?tab=`, `Attachments` para documentos, `AuditTrail` para histórico.
7. Nada de dados fictícios: sem registros → estado vazio profissional.

## Permissões
Módulos: dashboard, vehicles, drivers, tires, fines, maintenance, checklists, fuel, reports, users, settings, audit.
Ações: view, create, edit, delete. A matriz fica em `role_permissions` (por empresa) e é verificada no banco (RLS via `has_permission`) e no servidor (`can`).

## Ambiente local de testes
Postgres em `localhost:54322` (usuário postgres, sem senha), GoTrue em :9999, PostgREST em :3001 e um gateway em `localhost:54321`
que imita as rotas do Supabase (`/auth/v1`, `/rest/v1`, `/storage/v1`). Após alterar funções/tabelas: `NOTIFY pgrst, 'reload schema'`.
