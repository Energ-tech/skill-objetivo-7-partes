"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Gauge, Info } from "lucide-react";
import { ActionForm, Field, FormActions, FormSection, Input, Select, SubmitButton, Textarea, useFormCtx } from "@/components/ui/form";
import { ButtonLink } from "@/components/ui/button";
import { fmtDateTime, fmtKm, fmtNumber } from "@/lib/format";
import { fuelTypeLabels, options } from "@/lib/labels";
import type { ActionState } from "@/lib/types";
import type { VehicleHint } from "./data";

type Option = { value: string; label: string };

const parseNum = (v: string) => {
  if (!v) return null;
  const n = v.includes(",") ? Number(v.replace(/\./g, "").replace(",", ".")) : Number(v);
  return Number.isFinite(n) ? n : null;
};

export function FuelForm({
  action,
  defaults,
  vehicles,
  hints,
  drivers,
  fixedDriver,
  cancelHref,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  vehicles: Option[];
  hints: Record<string, VehicleHint>;
  drivers: Option[];
  fixedDriver?: { id: string; name: string } | null;
  cancelHref: string;
}) {
  return (
    <ActionForm
      action={action}
      defaults={defaults}
      onSuccess={(s) => {
        if (s.values?.flags)
          toast.warning("Abastecimento salvo com divergências", {
            description: `${s.values.flags}. O lançamento ficou pendente de revisão.`,
            duration: 10000,
          });
      }}
    >
      <FuelFields vehicles={vehicles} hints={hints} drivers={drivers} fixedDriver={fixedDriver} />
      <FormActions>
        <ButtonLink href={cancelHref} variant="outline">
          Cancelar
        </ButtonLink>
        <SubmitButton>Salvar abastecimento</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

function FuelFields({
  vehicles,
  hints,
  drivers,
  fixedDriver,
}: {
  vehicles: Option[];
  hints: Record<string, VehicleHint>;
  drivers: Option[];
  fixedDriver?: { id: string; name: string } | null;
}) {
  const { defaults, state } = useFormCtx();
  const str = (k: string) => (defaults?.[k] === null || defaults?.[k] === undefined ? "" : String(defaults[k]));
  const [vehicleId, setVehicleId] = useState(str("vehicle_id"));
  const [fuelType, setFuelType] = useState(str("fuel_type") || "diesel_s10");
  const [liters, setLiters] = useState(str("liters"));
  const [price, setPrice] = useState(str("price_per_liter"));
  const [total, setTotal] = useState(str("total_amount"));
  const [odometer, setOdometer] = useState(str("odometer_km"));

  const hint = vehicleId ? hints[vehicleId] : undefined;
  const expected = hint?.avgKml ?? hint?.expectedKml ?? null;
  const lastKm = hint?.lastFuel?.km ?? null;
  const odo = parseNum(odometer);
  const lit = parseNum(liters);
  const distance = odo !== null && lastKm !== null ? odo - lastKm : null;
  const previewKml = distance && distance > 0 && lit ? distance / lit : null;

  function recalc(l: string, p: string) {
    const a = parseNum(l);
    const b = parseNum(p);
    if (a && b) setTotal((Math.round(a * b * 100) / 100).toFixed(2));
  }

  const err = (k: string) => state.errors?.[k]?.[0];

  return (
    <>
      <FormSection title="Veículo e motorista" description="Selecione o veículo para ver o último hodômetro e o consumo esperado.">
        <Field label="Veículo" name="vehicle_id" required className="sm:col-span-2">
          <select
            id="vehicle_id"
            name="vehicle_id"
            className="input pr-8"
            aria-invalid={!!err("vehicle_id")}
            value={vehicleId}
            onChange={(e) => {
              setVehicleId(e.target.value);
              const ft = hints[e.target.value]?.fuelType;
              if (ft) setFuelType(ft);
            }}
          >
            <option value="">Selecione o veículo</option>
            {vehicles.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
        {fixedDriver ? (
          <Field label="Motorista">
            <div className="input flex items-center bg-ink-50 text-ink-700">{fixedDriver.name}</div>
          </Field>
        ) : (
          <Select name="driver_id" label="Motorista" options={drivers} placeholder="Não informado" />
        )}
        {hint && (
          <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 sm:col-span-2 xl:col-span-3">
            <span className="flex items-center gap-1.5">
              <Gauge className="size-4" /> Hodômetro do veículo: <strong>{fmtKm(hint.odometer)}</strong>
            </span>
            <span>
              Último abastecimento:{" "}
              <strong>{hint.lastFuel ? `${fmtKm(hint.lastFuel.km)} em ${fmtDateTime(hint.lastFuel.at)}` : "nenhum registrado"}</strong>
            </span>
            <span>
              Consumo esperado:{" "}
              <strong>
                {expected ? `${fmtNumber(expected, 2)} km/L` : "não definido"}
                {hint.avgKml ? " (média recente)" : hint.expectedKml ? " (cadastro)" : ""}
              </strong>
            </span>
            {hint.tank && (
              <span>
                Tanque: <strong>{fmtNumber(hint.tank, 0)} L</strong>
              </span>
            )}
          </div>
        )}
      </FormSection>

      <FormSection title="Abastecimento" description="O valor total é calculado automaticamente, mas pode ser ajustado conforme o cupom.">
        <Input name="fueled_at" label="Data e hora" type="datetime-local" required />
        <Field label="Hodômetro (km)" name="odometer_km" required>
          <input
            id="odometer_km"
            name="odometer_km"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.1"
            className="input"
            aria-invalid={!!err("odometer_km")}
            value={odometer}
            onChange={(e) => setOdometer(e.target.value)}
          />
        </Field>
        <Field label="Combustível" name="fuel_type" required>
          <select id="fuel_type" name="fuel_type" className="input pr-8" value={fuelType} onChange={(e) => setFuelType(e.target.value)}>
            {options(fuelTypeLabels).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Litros" name="liters" required>
          <input
            id="liters"
            name="liters"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.001"
            className="input"
            aria-invalid={!!err("liters")}
            value={liters}
            onChange={(e) => {
              setLiters(e.target.value);
              recalc(e.target.value, price);
            }}
          />
        </Field>
        <Field label="Preço por litro (R$)" name="price_per_liter" required>
          <input
            id="price_per_liter"
            name="price_per_liter"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.001"
            className="input"
            aria-invalid={!!err("price_per_liter")}
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              recalc(liters, e.target.value);
            }}
          />
        </Field>
        <Field label="Valor total (R$)" name="total_amount" required hint="Calculado a partir de litros × preço.">
          <input
            id="total_amount"
            name="total_amount"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            className="input font-semibold"
            aria-invalid={!!err("total_amount")}
            value={total}
            onChange={(e) => setTotal(e.target.value)}
          />
        </Field>
        {odo !== null && lastKm !== null && (
          <div
            className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-xs sm:col-span-2 xl:col-span-3 ${
              distance !== null && distance <= 0 ? "border-amber-200 bg-amber-50 text-amber-900" : "border-ink-200 bg-ink-50 text-ink-700"
            }`}
          >
            <Info className="mt-0.5 size-4 shrink-0" />
            {distance !== null && distance <= 0 ? (
              <span>
                O hodômetro informado é menor ou igual ao do último abastecimento ({fmtKm(lastKm)}). O lançamento será salvo, mas ficará marcado como divergência para revisão.
              </span>
            ) : (
              <span>
                Distância desde o último abastecimento: <strong>{fmtKm(distance)}</strong>
                {previewKml && (
                  <>
                    {" "}· consumo estimado <strong>{fmtNumber(previewKml, 2)} km/L</strong>
                    {expected ? ` (esperado ${fmtNumber(expected, 2)} km/L)` : ""}
                  </>
                )}
              </span>
            )}
          </div>
        )}
      </FormSection>

      <FormSection title="Posto e comprovante" description="Após salvar, anexe a foto do cupom fiscal na página do lançamento.">
        <Input name="station" label="Posto" placeholder="Ex.: Posto Graal km 150" maxLength={120} />
        <Input name="city" label="Cidade" placeholder="Ex.: Registro/SP" maxLength={120} />
        <Input name="invoice_number" label="Nº nota / cupom" maxLength={60} />
        <label className="flex items-center gap-2 text-sm text-ink-700 sm:col-span-2 xl:col-span-3">
          <Input name="full_tank" type="checkbox" /> Tanque cheio (completou o tanque)
        </label>
        <Textarea name="notes" label="Observações" wrapperClassName="sm:col-span-2 xl:col-span-3" maxLength={2000} />
      </FormSection>
    </>
  );
}
