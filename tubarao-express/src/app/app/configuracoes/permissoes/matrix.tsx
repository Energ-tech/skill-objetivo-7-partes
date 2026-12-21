"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { ACTIONS, MODULES } from "@/lib/modules";
import { cn } from "@/lib/format";
import type { AppAction, AppModule, AppRole, PermissionMap } from "@/lib/types";
import { savePermissions } from "./actions";

export function PermissionMatrix({ role, initial, editable }: { role: AppRole; initial: PermissionMap; editable: boolean }) {
  const [perms, setPerms] = useState(initial);
  const locked = role === "admin";
  const dirty = JSON.stringify(perms) !== JSON.stringify(initial);

  function toggle(m: AppModule, a: AppAction, value: boolean) {
    setPerms((prev) => {
      const next = { ...prev, [m]: { ...prev[m], [a]: value } };
      if (a !== "view" && value) next[m].view = true; // cadastrar/editar/excluir exigem visualizar
      if (a === "view" && !value) next[m] = { view: false, create: false, edit: false, delete: false };
      return next;
    });
  }

  const disabled = locked || !editable;
  return (
    <ActionForm action={savePermissions.bind(null, role)}>
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Módulo</th>
              {ACTIONS.map((a) => (
                <th key={a.key} className="text-center">{a.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.key}>
                <td className="font-medium text-ink-900">{m.label}</td>
                {ACTIONS.map((a) => {
                  const checked = locked ? true : perms[m.key][a.key];
                  return (
                    <td key={a.key} className="text-center">
                      <label className={cn("inline-flex size-9 items-center justify-center rounded-lg", !disabled && "cursor-pointer hover:bg-ink-100")}>
                        <input
                          type="checkbox"
                          name={`p.${m.key}.${a.key}`}
                          checked={checked}
                          disabled={disabled}
                          onChange={(e) => toggle(m.key, a.key, e.target.checked)}
                          aria-label={`${m.label}: ${a.label}`}
                          className="size-4 rounded border-ink-300 accent-brand-600"
                        />
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 px-5 py-4">
        <p className="flex items-center gap-2 text-xs text-ink-500">
          {locked ? (
            <><Lock className="size-3.5" /> O perfil Administrador possui sempre acesso total e não pode ser alterado.</>
          ) : !editable ? (
            <><Lock className="size-3.5" /> Somente administradores podem alterar permissões.</>
          ) : dirty ? (
            <span className="font-medium text-amber-700">Há alterações não salvas.</span>
          ) : (
            "Marcar Cadastrar, Editar ou Excluir habilita Visualizar automaticamente."
          )}
        </p>
        {!disabled && <SubmitButton>Salvar permissões</SubmitButton>}
      </div>
    </ActionForm>
  );
}
