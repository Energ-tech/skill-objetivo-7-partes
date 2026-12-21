"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Copy, KeyRound, Loader2, Pencil, UserPlus } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { DialogForm } from "@/components/ui/dialog-form";
import { ActionForm, Input, Select, SubmitButton } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import type { ActionState } from "@/lib/types";
import { createUser, resetUserPassword, updateUser, type UserActionState } from "./actions";

type Opt = { value: string; label: string };

function PasswordReveal({ email, password, onClose }: { email?: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Anote ou copie a senha agora: <strong>ela não será exibida novamente.</strong> Oriente o usuário a trocá-la em “Meu perfil” no primeiro acesso.
      </div>
      {email && (
        <p className="text-sm text-ink-600">
          Usuário: <strong className="text-ink-900">{email}</strong>
        </p>
      )}
      <div className="flex items-center gap-2">
        <code data-testid="temp-password" className="flex-1 rounded-lg border border-ink-200 bg-ink-50 px-4 py-3 font-mono text-lg tracking-wider text-ink-950">
          {password}
        </code>
        <button
          type="button"
          className={buttonClass({ variant: "outline" })}
          onClick={async () => {
            await navigator.clipboard?.writeText(password).catch(() => undefined);
            setCopied(true);
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? "Copiada" : "Copiar"}
        </button>
      </div>
      <div className="flex justify-end">
        <button type="button" className={buttonClass({ variant: "secondary" })} onClick={onClose}>
          Concluir
        </button>
      </div>
    </div>
  );
}

export function CreateUserDialog({ roles, branches, canCreateAdmin }: { roles: Opt[]; branches: Opt[]; canCreateAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"password" | "invite">("password");
  const [result, setResult] = useState<{ password: string; email?: string } | null>(null);
  const close = () => {
    setOpen(false);
    setResult(null);
    setMode("password");
  };
  return (
    <>
      <button type="button" className={buttonClass({ variant: "primary" })} onClick={() => setOpen(true)}>
        <UserPlus /> Novo usuário
      </button>
      <Dialog open={open} onClose={close} title={result ? "Usuário criado" : "Novo usuário"} description={result ? undefined : "O usuário terá acesso apenas aos módulos liberados para o perfil escolhido."} size="lg">
        {result ? (
          <PasswordReveal email={result.email} password={result.password} onClose={close} />
        ) : (
          <ActionForm
            action={createUser as (p: ActionState, fd: FormData) => Promise<ActionState>}
            onSuccess={(s) => {
              const r = s as UserActionState;
              if (r.password) setResult({ password: r.password, email: r.email });
              else close();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="full_name" label="Nome completo" required wrapperClassName="sm:col-span-2" />
              <Input name="email" label="E-mail" type="email" required autoComplete="off" />
              <Input name="phone" label="Telefone" inputMode="tel" placeholder="(11) 99999-9999" />
              <Select name="role" label="Perfil de acesso" required placeholder="Selecione" options={canCreateAdmin ? roles : roles.filter((r) => r.value !== "admin")} />
              <Select name="branch_id" label="Unidade" placeholder="Todas / não definida" options={branches} />
              <fieldset className="sm:col-span-2">
                <legend className="mb-1.5 text-xs font-semibold text-ink-700">Forma de acesso</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    { v: "password", t: "Senha provisória", d: "Você informa ou gera a senha e repassa ao usuário." },
                    { v: "invite", t: "Convite por e-mail", d: "O usuário recebe um link para definir a própria senha." },
                  ].map((o) => (
                    <label key={o.v} className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${mode === o.v ? "border-brand-600 bg-brand-50/40" : "border-ink-200"}`}>
                      <input type="radio" name="mode" value={o.v} checked={mode === o.v} onChange={() => setMode(o.v as "password" | "invite")} className="mt-0.5 accent-brand-600" />
                      <span>
                        <span className="block font-medium text-ink-900">{o.t}</span>
                        <span className="block text-xs text-ink-500">{o.d}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {mode === "password" && (
                <Input name="password" label="Senha provisória" type="text" autoComplete="new-password" hint="Deixe em branco para gerar automaticamente (mín. 8 caracteres, letras e números)." wrapperClassName="sm:col-span-2" />
              )}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={buttonClass({ variant: "outline" })} onClick={close}>
                Cancelar
              </button>
              <SubmitButton pendingText="Criando…">{mode === "invite" ? "Enviar convite" : "Criar usuário"}</SubmitButton>
            </div>
          </ActionForm>
        )}
      </Dialog>
    </>
  );
}

export function EditUserDialog({
  user, roles, branches, roleLocked,
}: {
  user: { id: string; full_name: string; phone: string | null; role: string; branch_id: string | null };
  roles: Opt[];
  branches: Opt[];
  roleLocked?: string;
}) {
  return (
    <DialogForm
      trigger={<><Pencil /> <span className="hidden lg:inline">Editar</span></>}
      title={`Editar ${user.full_name}`}
      action={updateUser.bind(null, user.id)}
      defaults={{ full_name: user.full_name, phone: user.phone, role: user.role, branch_id: user.branch_id }}
      variant="ghost"
      size="sm"
      dialogSize="md"
    >
      <Input name="full_name" label="Nome completo" required wrapperClassName="sm:col-span-2" />
      <Input name="phone" label="Telefone" inputMode="tel" />
      <Select name="branch_id" label="Unidade" placeholder="Todas / não definida" options={branches} />
      <Select name="role" label="Perfil de acesso" required options={roles} wrapperClassName="sm:col-span-2" hint={roleLocked} />
    </DialogForm>
  );
}

export function ResetPasswordButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => {
    setOpen(false);
    setPassword(null);
  };
  return (
    <>
      <button type="button" className={buttonClass({ variant: "ghost", size: "sm" })} onClick={() => setOpen(true)} title="Redefinir senha">
        <KeyRound /> <span className="hidden lg:inline">Senha</span>
      </button>
      <Dialog open={open} onClose={() => !pending && close()} title={password ? "Nova senha provisória" : "Redefinir senha?"}>
        {password ? (
          <PasswordReveal password={password} onClose={close} />
        ) : (
          <>
            <p className="text-sm text-ink-600">
              Uma nova senha provisória será gerada para <strong>{name}</strong>. A senha atual deixará de funcionar imediatamente.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={buttonClass({ variant: "outline" })} onClick={close} disabled={pending}>
                Cancelar
              </button>
              <button
                type="button"
                className={buttonClass({ variant: "primary" })}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await resetUserPassword(id);
                    if (r.ok && r.password) setPassword(r.password);
                    else toast.error(r.message ?? "Não foi possível redefinir a senha.");
                  })
                }
              >
                {pending && <Loader2 className="animate-spin" />} Gerar nova senha
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
