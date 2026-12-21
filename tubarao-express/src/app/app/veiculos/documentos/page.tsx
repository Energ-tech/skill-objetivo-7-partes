import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Table } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, formatPlate, todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Documentação da frota" };

export default async function DocumentsPage({ searchParams }: PageProps<"/app/veiculos/documentos">) {
  await requirePermission("vehicles");
  const sp = await searchParams;
  const situation = typeof sp.situacao === "string" ? sp.situacao : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const today = todayISO();
  const in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const supabase = await createClient();
  let query = supabase
    .from("vehicle_documents")
    .select("id, doc_type, number, expiry_date, vehicle_id, vehicles!inner(plate, brand, model)")
    .order("expiry_date", { ascending: true, nullsFirst: false })
    .limit(500);
  if (situation === "vencidos") query = query.lt("expiry_date", today);
  if (situation === "vencendo") query = query.gte("expiry_date", today).lte("expiry_date", in30);
  if (q) query = query.or(`doc_type.ilike.%${q.replace(/[%,()]/g, "")}%,number.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data } = await query;

  return (
    <>
      <PageHeader
        title="Documentação da frota"
        description="Validades de CRLV, seguros, ANTT, tacógrafo e demais documentos de todos os veículos."
        breadcrumbs={[{ label: "Veículos", href: "/app/veiculos" }, { label: "Documentação" }]}
      />
      <Card>
        <FilterBar basePath="/app/veiculos/documentos" q={q} placeholder="Tipo ou número do documento" hasFilters={!!(q || situation)}>
          <FilterSelect
            name="situacao"
            value={situation}
            placeholder="Todas as situações"
            options={[
              { value: "vencidos", label: "Vencidos" },
              { value: "vencendo", label: "Vencendo em 30 dias" },
            ]}
          />
        </FilterBar>
        {!data || data.length === 0 ? (
          <EmptyState icon={FileText} title="Nenhum documento encontrado" description="Cadastre documentos na aba Documentação de cada veículo." />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Veículo</th>
                <th>Documento</th>
                <th>Número</th>
                <th>Validade</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => {
                const v = d.vehicles as unknown as { plate: string; brand: string; model: string };
                const expired = d.expiry_date && d.expiry_date < today;
                const soon = d.expiry_date && !expired && d.expiry_date <= in30;
                return (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/app/veiculos/${d.vehicle_id}?tab=documentos`} className="font-mono font-bold hover:text-brand-700">
                        {formatPlate(v.plate)}
                      </Link>
                      <span className="ml-2 text-xs text-ink-500">
                        {v.brand} {v.model}
                      </span>
                    </td>
                    <td className="font-medium">{d.doc_type}</td>
                    <td>{d.number ?? "—"}</td>
                    <td>{fmtDate(d.expiry_date)}</td>
                    <td>
                      {!d.expiry_date ? <Badge>Sem validade</Badge> : expired ? <Badge tone="danger">Vencido</Badge> : soon ? <Badge tone="warning">Vence em breve</Badge> : <Badge tone="success">Em dia</Badge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
