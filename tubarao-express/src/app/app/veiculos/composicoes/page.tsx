import type { Metadata } from "next";
import Link from "next/link";
import { Link2, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { DialogForm } from "@/components/ui/dialog-form";
import { Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { EmptyState } from "@/components/ui/empty-state";
import { Table } from "@/components/ui/table";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime, formatPlate } from "@/lib/format";
import { vehicleTypeLabels } from "@/lib/labels";
import { coupleVehicles, uncoupleVehicles } from "../actions";

export const metadata: Metadata = { title: "Composições" };

type V = { id: string; plate: string; brand: string; model: string; type: string };

export default async function CouplingsPage() {
  const session = await requirePermission("vehicles");
  const supabase = await createClient();
  const [{ data: active }, { data: history }, { data: vehicles }] = await Promise.all([
    supabase
      .from("vehicle_couplings")
      .select("id, position, coupled_at, notes, tractor:vehicles!vehicle_couplings_tractor_id_fkey(id, plate, brand, model, type), trailer:vehicles!vehicle_couplings_trailer_id_fkey(id, plate, brand, model, type)")
      .is("uncoupled_at", null)
      .order("coupled_at", { ascending: false }),
    supabase
      .from("vehicle_couplings")
      .select("id, position, coupled_at, uncoupled_at, tractor:vehicles!vehicle_couplings_tractor_id_fkey(plate), trailer:vehicles!vehicle_couplings_trailer_id_fkey(plate)")
      .not("uncoupled_at", "is", null)
      .order("uncoupled_at", { ascending: false })
      .limit(30),
    supabase.from("vehicles").select("id, plate, brand, model, type").in("status", ["active", "maintenance"]).order("plate"),
  ]);

  const tractors = (vehicles ?? []).filter((v) => ["tractor", "truck"].includes(v.type));
  const trailers = (vehicles ?? []).filter((v) => ["trailer", "semi_trailer", "implement"].includes(v.type));
  const opt = (v: V) => ({ value: v.id, label: `${formatPlate(v.plate)} · ${v.brand} ${v.model} (${vehicleTypeLabels[v.type]})` });

  // Agrupa por veículo trator
  const groups = new Map<string, { tractor: V; items: { id: string; position: number; coupled_at: string; trailer: V }[] }>();
  for (const c of active ?? []) {
    const t = c.tractor as unknown as V;
    const g = groups.get(t.id) ?? { tractor: t, items: [] };
    g.items.push({ id: c.id, position: c.position, coupled_at: c.coupled_at, trailer: c.trailer as unknown as V });
    groups.set(t.id, g);
  }
  const canEdit = can(session, "vehicles", "edit");

  return (
    <>
      <PageHeader
        title="Composições"
        description="Engates entre cavalos mecânicos, carretas e implementos, com histórico."
        breadcrumbs={[{ label: "Veículos", href: "/app/veiculos" }, { label: "Composições" }]}
        actions={
          canEdit && (
            <DialogForm trigger={<><Plus /> Novo engate</>} title="Registrar engate" action={coupleVehicles} defaults={{ position: 1 }}>
              <Select name="tractor_id" label="Cavalo mecânico / caminhão" required options={tractors.map(opt)} placeholder="Selecione" wrapperClassName="sm:col-span-2" />
              <Select name="trailer_id" label="Carreta / implemento" required options={trailers.map(opt)} placeholder="Selecione" wrapperClassName="sm:col-span-2" />
              <Input name="position" label="Posição na composição" type="number" min={1} max={5} hint="1 = primeira carreta, 2 = segunda (bitrem/rodotrem)" />
              <Textarea name="notes" label="Observações" />
            </DialogForm>
          )
        }
      />
      {groups.size === 0 ? (
        <Card>
          <EmptyState
            icon={Link2}
            title="Nenhuma composição ativa"
            description={
              tractors.length === 0 || trailers.length === 0
                ? "Cadastre pelo menos um cavalo mecânico (ou caminhão) e uma carreta para montar composições."
                : "Registre o engate entre um cavalo mecânico e suas carretas ou implementos."
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[...groups.values()].map((g) => (
            <Card key={g.tractor.id} className="overflow-hidden">
              <div className="flex items-center gap-3 bg-ink-950 px-5 py-3 text-white">
                <Link href={`/app/veiculos/${g.tractor.id}`} className="rounded border border-white/30 px-2 py-0.5 font-mono text-sm font-bold hover:border-brand-500">
                  {formatPlate(g.tractor.plate)}
                </Link>
                <span className="text-sm text-ink-300">
                  {g.tractor.brand} {g.tractor.model}
                </span>
              </div>
              <ul className="divide-y divide-ink-100">
                {g.items
                  .sort((a, b) => a.position - b.position)
                  .map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="flex size-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{i.position}</span>
                      <div className="flex-1">
                        <Link href={`/app/veiculos/${i.trailer.id}`} className="font-mono text-sm font-bold hover:text-brand-700">
                          {formatPlate(i.trailer.plate)}
                        </Link>
                        <p className="text-xs text-ink-500">
                          {vehicleTypeLabels[i.trailer.type]} · {i.trailer.brand} {i.trailer.model} · engatada em {fmtDateTime(i.coupled_at)}
                        </p>
                      </div>
                      {canEdit && (
                        <ConfirmAction action={uncoupleVehicles.bind(null, i.id)} title="Registrar desengate?" confirmLabel="Desengatar" danger={false} variant="outline">
                          Desengatar
                        </ConfirmAction>
                      )}
                    </li>
                  ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
      {history && history.length > 0 && (
        <Card className="mt-6">
          <CardHeader title="Histórico de engates" description="Últimos 30 desengates registrados." />
          <Table>
            <thead>
              <tr>
                <th>Trator</th>
                <th>Carreta / implemento</th>
                <th>Engate</th>
                <th>Desengate</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="font-mono">{formatPlate((h.tractor as unknown as { plate: string }).plate)}</td>
                  <td className="font-mono">{formatPlate((h.trailer as unknown as { plate: string }).plate)}</td>
                  <td>{fmtDateTime(h.coupled_at)}</td>
                  <td>{fmtDateTime(h.uncoupled_at)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </>
  );
}
