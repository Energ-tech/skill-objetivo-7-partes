import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime, fmtKm, fmtMoney } from "@/lib/format";
import { tireMovementLabels } from "@/lib/labels";
import { VehiclePos } from "./tire-ui";

type Plate = { plate: string } | null;

export async function userNames(ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (unique.length === 0) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name").in("id", unique);
  return new Map((data ?? []).map((p) => [p.id, p.full_name as string]));
}

export type MovementRow = {
  id: string;
  type: string;
  from_position: string | null;
  to_position: string | null;
  from_vehicle_id: string | null;
  to_vehicle_id: string | null;
  km_run: number | null;
  cost: number;
  provider: string | null;
  notes: string | null;
  moved_at: string;
  created_by: string | null;
  vehicle_odometer: number | null;
  from_vehicle: unknown;
  to_vehicle: unknown;
  tire_id?: string;
  tires?: unknown;
};

export function MovementTable({ rows, names, showTire }: { rows: MovementRow[]; names: Map<string, string>; showTire?: boolean }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Data</th>
          {showTire && <th>Pneu</th>}
          <th>Tipo</th>
          <th>De</th>
          <th>Para</th>
          <th className="text-right">Hodômetro</th>
          <th className="text-right">Km rodado</th>
          <th className="text-right">Custo</th>
          <th>Fornecedor / obs.</th>
          <th>Usuário</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((m) => (
          <tr key={m.id}>
            <td className="whitespace-nowrap">{fmtDateTime(m.moved_at)}</td>
            {showTire && (
              <td>
                {m.tire_id ? (
                  <Link href={`/app/pneus/${m.tire_id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                    {(m.tires as { serial_number: string } | null)?.serial_number ?? "—"}
                  </Link>
                ) : (
                  "—"
                )}
                {(m.tires as { fire_number: string | null } | null)?.fire_number && (
                  <span className="ml-1 text-xs text-ink-400">#{(m.tires as { fire_number: string }).fire_number}</span>
                )}
              </td>
            )}
            <td>
              <Badge tone={movementTone(m.type)}>{tireMovementLabels[m.type] ?? m.type}</Badge>
            </td>
            <td>
              <VehiclePos id={m.from_vehicle_id} plate={(m.from_vehicle as Plate)?.plate} position={m.from_position} />
            </td>
            <td>
              <VehiclePos id={m.to_vehicle_id} plate={(m.to_vehicle as Plate)?.plate} position={m.to_position} />
            </td>
            <td className="text-right tabular-nums">{m.vehicle_odometer !== null ? fmtKm(m.vehicle_odometer) : "—"}</td>
            <td className="text-right tabular-nums">{m.km_run !== null ? fmtKm(m.km_run) : "—"}</td>
            <td className="text-right tabular-nums">{Number(m.cost) > 0 ? fmtMoney(m.cost) : "—"}</td>
            <td className="max-w-xs text-xs text-ink-600">
              {[m.provider, m.notes].filter(Boolean).join(" · ") || "—"}
            </td>
            <td className="whitespace-nowrap text-xs">{(m.created_by && names.get(m.created_by)) ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function movementTone(type: string) {
  if (type === "install" || type === "return_retread" || type === "return_repair") return "success" as const;
  if (type === "discard") return "danger" as const;
  if (type === "send_retread" || type === "send_repair") return "warning" as const;
  if (type === "rotate" || type === "remove") return "info" as const;
  return "neutral" as const;
}

