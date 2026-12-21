import Link from "next/link";
import { AlertTriangle, ClipboardCheck, Fuel, ChevronRight } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { can, type Session } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime, fmtMoney, fmtNumber, formatPlate } from "@/lib/format";
import { checklistKindLabels } from "@/lib/labels";

type Plate = { plate: string } | null;

/** Home simplificada para o perfil Motorista. */
export async function DriverHome({ session }: { session: Session }) {
  const supabase = await createClient();
  const canChecklist = can(session, "checklists", "view");
  const canFuel = can(session, "fuel", "view");
  const [{ data: driver }, checklists, fuel] = await Promise.all([
    supabase.from("drivers").select("id, name").eq("profile_id", session.userId).maybeSingle(),
    canChecklist
      ? supabase.from("checklists").select("id, kind, performed_at, issues_count, has_critical_issue, vehicles(plate)").order("performed_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: [] as never[] }),
    canFuel
      ? supabase.from("fuel_entries").select("id, fueled_at, liters, total_amount, km_per_liter, vehicles(plate)").order("fueled_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: [] as never[] }),
  ]);

  const shortcuts = [
    can(session, "checklists", "create") && { href: "/app/checklists/novo", label: "Novo checklist", desc: "Inspeção de saída ou retorno do veículo", icon: ClipboardCheck },
    can(session, "fuel", "create") && { href: "/app/abastecimento/novo", label: "Registrar abastecimento", desc: "Litros, valor e quilometragem", icon: Fuel },
  ].filter(Boolean) as { href: string; label: string; desc: string; icon: typeof Fuel }[];

  return (
    <div className="space-y-6">
      {!driver && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>Seu usuário ainda não está vinculado a um cadastro de motorista. Peça ao gestor da frota para fazer o vínculo em Motoristas — assim seus checklists e abastecimentos ficam associados a você.</p>
        </div>
      )}
      {shortcuts.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {shortcuts.map((s) => (
            <Link key={s.href} href={s.href} className="card group flex items-center gap-4 p-5 transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
                <s.icon className="size-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-semibold text-ink-950">{s.label}</span>
                <span className="block text-sm text-ink-500">{s.desc}</span>
              </span>
              <ChevronRight className="size-5 text-ink-300 group-hover:text-brand-600" />
            </Link>
          ))}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        {canChecklist && (
          <Card>
            <CardHeader title="Meus últimos checklists" />
            {checklists.data && checklists.data.length > 0 ? (
              <ul className="divide-y divide-ink-100">
                {checklists.data.map((c) => (
                  <li key={c.id}>
                    <Link href={`/app/checklists/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink-900">
                          {checklistKindLabels[c.kind] ?? c.kind} · <span className="font-mono">{formatPlate((c.vehicles as unknown as Plate)?.plate)}</span>
                        </span>
                        <span className="block text-xs text-ink-500">{fmtDateTime(c.performed_at)}</span>
                      </span>
                      {c.issues_count > 0 ? (
                        <Badge tone={c.has_critical_issue ? "danger" : "warning"}>{c.issues_count} problema(s)</Badge>
                      ) : (
                        <Badge tone="success">Sem problemas</Badge>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-ink-500">Você ainda não realizou checklists.</p>
            )}
          </Card>
        )}
        {canFuel && (
          <Card>
            <CardHeader title="Meus últimos abastecimentos" />
            {fuel.data && fuel.data.length > 0 ? (
              <ul className="divide-y divide-ink-100">
                {fuel.data.map((f) => (
                  <li key={f.id}>
                    <Link href={`/app/abastecimento/${f.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink-900">
                          <span className="font-mono">{formatPlate((f.vehicles as unknown as Plate)?.plate)}</span> · {fmtNumber(f.liters, 1)} L
                        </span>
                        <span className="block text-xs text-ink-500">{fmtDateTime(f.fueled_at)}</span>
                      </span>
                      <span className="text-right text-sm tabular-nums text-ink-900">
                        {fmtMoney(f.total_amount)}
                        {f.km_per_liter && <span className="block text-xs text-ink-500">{fmtNumber(f.km_per_liter, 2)} km/L</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-ink-500">Você ainda não registrou abastecimentos.</p>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
