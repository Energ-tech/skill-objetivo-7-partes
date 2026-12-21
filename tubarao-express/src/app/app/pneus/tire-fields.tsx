"use client";

import { useState } from "react";
import { Field, useFormCtx } from "@/components/ui/form";

export type VehicleSlot = { id: string; label: string; km: number; free: string[] };

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/**
 * Seleção dependente veículo → posição livre (+ hodômetro).
 * Usada na instalação e no rodízio. Para o rodízio, `currentVehicleId` esconde o
 * hodômetro de destino quando o pneu permanece no mesmo veículo.
 */
export function VehiclePositionFields({
  vehicles,
  odometerName = "odometer",
  odometerLabel = "Hodômetro do veículo (km)",
  currentVehicleId,
}: {
  vehicles: VehicleSlot[];
  odometerName?: string;
  odometerLabel?: string;
  currentVehicleId?: string | null;
}) {
  const { defaults, state } = useFormCtx();
  const [vehicleId, setVehicleId] = useState(str(defaults?.vehicle_id));
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const err = (n: string) => !!state.errors?.[n]?.[0];
  const showOdometer = !currentVehicleId || (vehicleId !== "" && vehicleId !== currentVehicleId);

  return (
    <>
      <Field label="Veículo" name="vehicle_id" required className="sm:col-span-2">
        <select
          id="vehicle_id"
          name="vehicle_id"
          className="input pr-8"
          aria-invalid={err("vehicle_id")}
          value={vehicleId}
          onChange={(e) => setVehicleId(e.target.value)}
        >
          <option value="">Selecione o veículo</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label} — {v.free.length} posição(ões) livre(s)
            </option>
          ))}
        </select>
      </Field>
      <Field label="Posição livre" name="position" required>
        <select
          key={vehicleId}
          id="position"
          name="position"
          className="input pr-8"
          aria-invalid={err("position")}
          defaultValue={vehicle?.free.includes(str(defaults?.position)) ? str(defaults?.position) : ""}
          disabled={!vehicle}
        >
          <option value="">{vehicle ? "Selecione a posição" : "Escolha o veículo primeiro"}</option>
          {vehicle?.free.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </Field>
      {showOdometer ? (
        <Field
          label={odometerLabel}
          name={odometerName}
          required
          hint={vehicle ? `Atual do veículo: ${Math.round(vehicle.km).toLocaleString("pt-BR")} km` : undefined}
        >
          <input
            key={vehicleId}
            id={odometerName}
            name={odometerName}
            type="number"
            inputMode="decimal"
            min={vehicle?.km ?? 0}
            className="input"
            aria-invalid={err(odometerName)}
            defaultValue={str(defaults?.[odometerName]) || (vehicle ? String(vehicle.km) : "")}
          />
        </Field>
      ) : (
        <div className="hidden sm:block" />
      )}
    </>
  );
}

/** Campos de remoção: mostra fornecedor ou motivo conforme o destino. */
export function RemoveDestinationFields({ canRetread, retreadInfo }: { canRetread: boolean; retreadInfo: string }) {
  const { defaults, state } = useFormCtx();
  const [dest, setDest] = useState(str(defaults?.destination) || "stock");
  return (
    <>
      <Field label="Destino do pneu" name="destination" required hint={dest === "retreading" ? `Recapagens: ${retreadInfo}` : undefined}>
        <select
          id="destination"
          name="destination"
          className="input pr-8"
          value={dest}
          aria-invalid={!!state.errors?.destination}
          onChange={(e) => setDest(e.target.value)}
        >
          <option value="stock">Estoque</option>
          <option value="retreading" disabled={!canRetread}>
            Recapagem{canRetread ? "" : " (limite atingido)"}
          </option>
          <option value="maintenance">Conserto</option>
          <option value="discarded">Descarte</option>
        </select>
      </Field>
      {(dest === "retreading" || dest === "maintenance") && (
        <Field label="Fornecedor / reformadora" name="provider">
          <input id="provider" name="provider" className="input" defaultValue={str(defaults?.provider)} />
        </Field>
      )}
      {dest === "discarded" && (
        <Field label="Motivo do descarte" name="reason" required className="sm:col-span-2">
          <input id="reason" name="reason" className="input" aria-invalid={!!state.errors?.reason} defaultValue={str(defaults?.reason)} placeholder="Ex.: carcaça danificada, corte lateral" />
        </Field>
      )}
    </>
  );
}

/** Campos de inspeção com indicação em tempo real de desgaste irregular e sulco mínimo. */
export function InspectionFields({ minTread, recommendedPsi, defaultOdometer }: { minTread: number; recommendedPsi: number | null; defaultOdometer?: number | null }) {
  const { defaults, state } = useFormCtx();
  const [t, setT] = useState({
    tread_outer_mm: str(defaults?.tread_outer_mm),
    tread_center_mm: str(defaults?.tread_center_mm),
    tread_inner_mm: str(defaults?.tread_inner_mm),
  });
  const [calib, setCalib] = useState(str(defaults?.is_calibration) === "on");
  const nums = Object.values(t)
    .map((v) => Number(v.replace(",", ".")))
    .filter((n, i) => Object.values(t)[i] !== "" && Number.isFinite(n));
  const min = nums.length ? Math.min(...nums) : null;
  const irregular = nums.length >= 2 && Math.max(...nums) - (min ?? 0) >= 2;
  const err = (n: string) => !!state.errors?.[n]?.[0];

  const treadInput = (name: keyof typeof t, label: string) => (
    <Field label={label} name={name}>
      <input
        id={name}
        name={name}
        type="number"
        inputMode="decimal"
        step="0.1"
        min={0}
        className="input"
        aria-invalid={err(name)}
        value={t[name]}
        onChange={(e) => setT((s) => ({ ...s, [name]: e.target.value }))}
      />
    </Field>
  );

  return (
    <>
      <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
        {treadInput("tread_outer_mm", "Sulco externo (mm)")}
        {treadInput("tread_center_mm", "Sulco central (mm)")}
        {treadInput("tread_inner_mm", "Sulco interno (mm)")}
      </div>
      <div className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600 sm:col-span-2">
        Sulco considerado (menor medição): <strong className="text-ink-900">{min === null ? "—" : `${min.toLocaleString("pt-BR")} mm`}</strong>
        {min !== null && min <= minTread + 1 && <span className="ml-2 font-semibold text-brand-700">· Próximo do limite ({minTread} mm)</span>}
        {irregular && <span className="ml-2 font-semibold text-amber-700">· Diferença ≥ 2 mm: desgaste irregular será marcado</span>}
      </div>
      <Field label="Pressão medida (psi)" name="pressure_psi" hint={recommendedPsi ? `Recomendada: ${recommendedPsi} psi` : undefined}>
        <input id="pressure_psi" name="pressure_psi" type="number" inputMode="decimal" step="0.5" className="input" defaultValue={str(defaults?.pressure_psi)} />
      </Field>
      <Field label="Hodômetro (km)" name="vehicle_odometer" hint="Opcional para pneus em estoque.">
        <input
          id="vehicle_odometer"
          name="vehicle_odometer"
          type="number"
          inputMode="decimal"
          className="input"
          aria-invalid={err("vehicle_odometer")}
          defaultValue={str(defaults?.vehicle_odometer) || (defaultOdometer ? String(defaultOdometer) : "")}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm text-ink-800">
        <input type="checkbox" name="is_calibration" className="size-4 accent-brand-600" checked={calib} onChange={(e) => setCalib(e.target.checked)} />
        Foi feita calibragem
      </label>
      {calib ? (
        <Field label="Pressão após calibrar (psi)" name="pressure_after_psi" required>
          <input
            id="pressure_after_psi"
            name="pressure_after_psi"
            type="number"
            inputMode="decimal"
            step="0.5"
            className="input"
            aria-invalid={err("pressure_after_psi")}
            defaultValue={str(defaults?.pressure_after_psi) || (recommendedPsi ? String(recommendedPsi) : "")}
          />
        </Field>
      ) : (
        <div className="hidden sm:block" />
      )}
      <label className="flex items-center gap-2 text-sm text-ink-800 sm:col-span-2">
        <input type="checkbox" name="irregular_wear" className="size-4 accent-brand-600" defaultChecked={str(defaults?.irregular_wear) === "on"} />
        Marcar desgaste irregular manualmente (ex.: escamamento, cortes, desgaste em degrau)
      </label>
      <Field label="Observações" name="notes" className="sm:col-span-2">
        <textarea id="notes" name="notes" rows={2} className="input min-h-16" defaultValue={str(defaults?.notes)} />
      </Field>
    </>
  );
}
