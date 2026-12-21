import Link from "next/link";
import { cn, fmtNumber, formatPlate } from "@/lib/format";

/** Barra de vida útil do pneu (pelo sulco). */
export function TreadBar({ pct, tread, nearLimit, compact }: { pct: number | null; tread?: number | string | null; nearLimit?: boolean | null; compact?: boolean }) {
  const v = pct === null || pct === undefined ? null : Number(pct);
  const color = v === null ? "bg-ink-300" : nearLimit || v <= 15 ? "bg-brand-600" : v <= 40 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className={cn("min-w-28", compact && "min-w-20")}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium tabular-nums text-ink-900">{tread !== undefined && tread !== null ? `${fmtNumber(tread, 1)} mm` : "—"}</span>
        <span className="tabular-nums text-ink-500">{v === null ? "—" : `${v}%`}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100" role="meter" aria-valuenow={v ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label="Vida útil restante">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${v ?? 0}%` }} />
      </div>
    </div>
  );
}

export function PositionChip({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <span className={cn("rounded px-1.5 py-0.5 font-mono text-[11px] font-bold", muted ? "bg-ink-100 text-ink-600" : "bg-ink-900 text-white")}>
      {children}
    </span>
  );
}

export function VehiclePos({ id, plate, position }: { id?: string | null; plate?: string | null; position?: string | null }) {
  if (!plate && !position) return <span className="text-ink-400">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {id && plate ? (
        <Link href={`/app/veiculos/${id}`} className="font-mono text-xs font-bold text-ink-900 hover:text-brand-700">
          {formatPlate(plate)}
        </Link>
      ) : plate ? (
        <span className="font-mono text-xs font-bold">{formatPlate(plate)}</span>
      ) : null}
      {position && <PositionChip muted>{position}</PositionChip>}
    </span>
  );
}

export const fmtCpk = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === ""
    ? "—"
    : `R$ ${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(Number(v))}`;

/** Tipo simplificado das linhas da view tire_stats. */
export type TireStat = {
  id: string;
  serial_number: string;
  fire_number: string | null;
  brand: string;
  model: string | null;
  size: string;
  status: string;
  vehicle_id: string | null;
  vehicle_plate: string | null;
  position: string | null;
  purchase_value: number;
  retread_count: number;
  max_retreads: number;
  current_tread_mm: number | null;
  min_tread_mm: number;
  km_total: number;
  total_cost: number;
  services_cost: number;
  cpk: number | null;
  tread_life_pct: number | null;
  near_limit: boolean | null;
  irregular_wear: boolean | null;
  last_inspection_at: string | null;
};
