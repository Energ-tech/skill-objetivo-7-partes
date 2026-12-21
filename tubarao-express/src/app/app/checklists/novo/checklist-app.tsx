"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle, Camera, Check, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, CloudOff, CloudUpload, ImagePlus,
  Loader2, MapPin, RefreshCw, ShieldAlert, Trash2, Truck, Wifi, WifiOff, X,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog } from "@/components/ui/dialog";
import { checklistKindLabels, vehicleTypeLabels } from "@/lib/labels";
import { cn, fmtDateTime, fmtKm, formatPlate } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { answerStatusLabels, groupBySection, type Answer, type AnswerStatus } from "../shared";
import {
  clearSent, compressImage, enqueue, listQueue, loadBundle, removeFromQueue, retryItem, saveBundle, syncQueue,
  type QueueItem, type QueueStatus, type RefBundle,
} from "./offline-store";
import { SignaturePad } from "./signature-pad";
import { useServiceWorker } from "./use-service-worker";

const STEPS = ["Modelo", "Veículo", "Itens", "Fotos", "Assinatura", "Resumo"] as const;
const OTHER = "__other";
const MAX_PHOTOS = 12;

// ---------------- Conectividade ----------------
function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}
function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

function uuid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
  );
}

type Photo = { id: string; name: string; type: string; blob: Blob; url: string };
type Resp = { status?: AnswerStatus; note: string };

const queueStatus: Record<QueueStatus, [string, Tone]> = {
  pending: ["Pendente", "warning"],
  sending: ["Enviando…", "info"],
  sent: ["Enviado", "success"],
  error: ["Erro", "danger"],
};

export function ChecklistApp({
  initialBundle,
  canViewList,
  canManageTemplates,
}: {
  initialBundle: RefBundle;
  canViewList: boolean;
  canManageTemplates: boolean;
}) {
  const online = useOnline();
  const [bundle, setBundle] = useState<RefBundle>(initialBundle);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const userId = initialBundle.userId;
  useServiceWorker();

  // ---------- Pacote de referência (offline) ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const stored = await loadBundle(userId);
        // Página servida do cache (offline) pode ser mais antiga que o pacote salvo.
        if (stored && stored.generatedAt > initialBundle.generatedAt) {
          if (alive) setBundle(stored);
        } else {
          await saveBundle(initialBundle);
        }
      } catch {
        toast.error("Não foi possível acessar o armazenamento do aparelho. O modo offline pode não funcionar.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [initialBundle, userId]);

  // ---------- Fila ----------
  const refreshQueue = useCallback(async () => {
    try {
      setQueue(await listQueue(userId));
    } catch {
      /* IndexedDB indisponível */
    }
  }, [userId]);

  const runSync = useCallback(
    async (manual = false) => {
      if (!navigator.onLine) {
        if (manual) toast.error("Sem conexão. Os checklists continuam salvos no aparelho.");
        return;
      }
      setSyncing(true);
      const timer = setInterval(refreshQueue, 700);
      try {
        await syncQueue(userId, manual);
      } finally {
        clearInterval(timer);
        setSyncing(false);
        const items = await listQueue(userId);
        setQueue(items);
        if (manual) {
          const errors = items.filter((i) => i.status === "error").length;
          const pend = items.filter((i) => i.status === "pending").length;
          if (errors) toast.error(`${errors} checklist(s) com erro. Veja o motivo no painel.`);
          else if (pend) toast.warning(`${pend} checklist(s) ainda pendente(s).`);
          else toast.success("Tudo sincronizado.");
        }
      }
    },
    [refreshQueue, userId],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshQueue().then(() => runSync());
    const onOnline = () => {
      toast.info("Conexão restabelecida. Sincronizando checklists…");
      runSync();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [refreshQueue, runSync]);

  // ---------- Assistente ----------
  const [step, setStep] = useState(0);
  const [templateId, setTemplateId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [odometer, setOdometer] = useState("");
  const [driverId, setDriverId] = useState(initialBundle.currentDriver?.id ?? "");
  const [driverName, setDriverName] = useState("");
  const [resp, setResp] = useState<Record<string, Resp>>({});
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [notes, setNotes] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [geoState, setGeoState] = useState<"idle" | "asking" | "ok" | "denied" | "unavailable">("idle");
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState<string | null>(null);
  const [discard, setDiscard] = useState<QueueItem | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const isDriver = bundle.role === "driver";
  const template = bundle.templates.find((t) => t.id === templateId) ?? null;
  const vehicles = useMemo(
    () => (template && template.vehicle_types.length ? bundle.vehicles.filter((v) => template.vehicle_types.includes(v.type)) : bundle.vehicles),
    [bundle.vehicles, template],
  );
  const vehicle = bundle.vehicles.find((v) => v.id === vehicleId) ?? null;
  const sections = useMemo(() => groupBySection(template?.items ?? []), [template]);
  const odoNum = odometer.trim() === "" ? null : Number(odometer.replace(",", "."));

  const pendingItems = (template?.items ?? []).filter((i) => {
    const r = resp[i.id];
    if (!r?.status) return i.required;
    return r.status === "nok" && !r.note.trim();
  });
  const answered = (template?.items ?? []).filter((i) => resp[i.id]?.status).length;
  const issues = (template?.items ?? []).filter((i) => resp[i.id]?.status === "nok");
  const criticalIssues = issues.filter((i) => i.critical);
  const resolvedDriverName = isDriver
    ? bundle.currentDriver?.name ?? ""
    : driverId === OTHER
      ? driverName.trim()
      : bundle.drivers.find((d) => d.id === driverId)?.name ?? "";

  // Geolocalização opcional
  useEffect(() => {
    if (step !== 1 || geoState !== "idle") return;
    if (!("geolocation" in navigator)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGeoState("unavailable");
      return;
    }
    setGeoState("asking");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) });
        setGeoState("ok");
      },
      (err) => setGeoState(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }, [step, geoState]);

  // Libera URLs das miniaturas
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  function stepError(s: number): string | null {
    if (s === 0 && !template) return "Selecione o modelo de checklist.";
    if (s === 1) {
      if (!vehicle) return "Selecione o veículo.";
      if (odoNum === null || !Number.isFinite(odoNum) || odoNum < 0) return "Informe o hodômetro (km) do veículo.";
      if (odoNum > 99_999_999) return "Hodômetro acima do permitido.";
      if (isDriver && !bundle.currentDriver) return "Seu usuário não está vinculado a um cadastro de motorista.";
      if (!resolvedDriverName) return "Informe o motorista.";
    }
    if (s === 2 && pendingItems.length) return `Há ${pendingItems.length} item(ns) pendente(s): responda os obrigatórios e descreva os problemas.`;
    if (s === 4 && !signature) return "A assinatura do motorista é obrigatória.";
    return null;
  }

  function go(to: number) {
    if (to > step) {
      for (let s = step; s < to; s++) {
        const err = stepError(s);
        if (err) {
          setShowErrors(true);
          toast.error(err);
          setStep(s);
          return;
        }
      }
    }
    setShowErrors(false);
    setStep(to);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function setAnswer(id: string, status: AnswerStatus) {
    setResp((r) => ({ ...r, [id]: { note: r[id]?.note ?? "", status } }));
  }
  function setNote(id: string, note: string) {
    setResp((r) => ({ ...r, [id]: { status: r[id]?.status, note } }));
  }
  function sectionOk(section: string) {
    const ids = (template?.items ?? []).filter((i) => i.section === section).map((i) => i.id);
    setResp((r) => {
      const next = { ...r };
      for (const id of ids) if (!next[id]?.status) next[id] = { status: "ok", note: next[id]?.note ?? "" };
      return next;
    });
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return toast.error(`Máximo de ${MAX_PHOTOS} fotos por checklist.`);
    const list = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
    const out: Photo[] = [];
    for (const f of list) {
      const c = await compressImage(f);
      out.push({ ...c, id: uuid(), url: URL.createObjectURL(c.blob) });
    }
    setPhotos((p) => [...p, ...out]);
  }
  function removePhoto(id: string) {
    setPhotos((p) => {
      const ph = p.find((x) => x.id === id);
      if (ph) URL.revokeObjectURL(ph.url);
      return p.filter((x) => x.id !== id);
    });
  }

  function reset() {
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setStep(0);
    setTemplateId("");
    setVehicleId("");
    setOdometer("");
    setDriverId(bundle.currentDriver?.id ?? "");
    setDriverName("");
    setResp({});
    setPhotos([]);
    setNotes("");
    setSignature(null);
    setShowErrors(false);
  }

  async function submit() {
    for (let s = 0; s < 5; s++) {
      const err = stepError(s);
      if (err) {
        toast.error(err);
        setShowErrors(true);
        setStep(s);
        return;
      }
    }
    if (!template || !vehicle || !signature) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const clientId = uuid();
      const answers: Answer[] = template.items.map((i) => ({
        item_id: i.id,
        section: i.section,
        label: i.label,
        status: resp[i.id]?.status ?? "na",
        note: resp[i.id]?.note.trim() || null,
        critical: i.critical,
      }));
      const item: QueueItem = {
        client_id: clientId,
        company_id: bundle.companyId,
        user_id: userId,
        payload: {
          client_id: clientId,
          template_id: template.id,
          template_version: template.version,
          template_name: template.name,
          kind: template.kind,
          vehicle_id: vehicle.id,
          vehicle_label: `${formatPlate(vehicle.plate)} · ${vehicle.brand} ${vehicle.model}`,
          driver_id: isDriver ? bundle.currentDriver?.id ?? null : driverId && driverId !== OTHER ? driverId : null,
          driver_name: resolvedDriverName,
          odometer_km: odoNum,
          performed_at: now,
          device_created_at: now,
          answers,
          notes: notes.trim() || null,
          signature_data: signature,
          latitude: geo?.lat ?? null,
          longitude: geo?.lng ?? null,
        },
        photos: photos.map(({ name, type, blob }) => ({ name, type, blob })),
        photo_count: photos.length,
        status: "pending",
        error: null,
        attempts: 0,
        created_at: now,
        updated_at: now,
        result: null,
      };
      await enqueue(item);
      reset();
      setJustSaved(clientId);
      await refreshQueue();
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      if (navigator.onLine) runSync();
      else toast.info("Sem conexão: checklist salvo no aparelho. Será enviado automaticamente.");
    } catch {
      toast.error("Não foi possível salvar o checklist no aparelho. Verifique o espaço disponível.");
    } finally {
      setSaving(false);
    }
  }

  const unsent = queue.filter((q) => q.status !== "sent");
  const savedItem = justSaved ? queue.find((q) => q.client_id === justSaved) : null;

  // ---------- Render ----------
  return (
    <div ref={topRef} className="mx-auto max-w-3xl scroll-mt-20 space-y-4 pb-24">
      {/* Barra de status */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2 text-xs">
        {online ? (
          <span data-testid="net-status" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
            <Wifi className="size-3.5" /> Online
          </span>
        ) : (
          <span data-testid="net-status" className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
            <WifiOff className="size-3.5" /> Offline
          </span>
        )}
        <span className="text-ink-500">Dados de referência de {fmtDateTime(bundle.generatedAt)}</span>
        <span className="ml-auto" />
        <Button type="button" variant="outline" size="sm" onClick={() => runSync(true)} disabled={syncing}>
          {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sincronizar agora
        </Button>
      </div>
      {!online && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <CloudOff className="mt-0.5 size-4 shrink-0" />
          Você está sem internet. Pode preencher normalmente: o checklist fica salvo neste aparelho e é enviado quando a conexão voltar.
        </p>
      )}

      {/* Confirmação */}
      {savedItem && (
        <Card className="border-emerald-200">
          <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <CheckCircle2 className="size-10 shrink-0 text-emerald-600" />
            <div className="flex-1">
              <p className="font-display font-semibold text-ink-900">
                {savedItem.status === "sent" ? "Checklist enviado" : savedItem.status === "error" ? "Checklist não aceito pelo servidor" : "Checklist salvo no aparelho"}
              </p>
              <p className="text-sm text-ink-600">
                {savedItem.status === "sent"
                  ? savedItem.result?.work_order_id
                    ? "Problemas encontrados: uma ordem de serviço foi aberta automaticamente para a manutenção."
                    : "Registro concluído sem problemas."
                  : savedItem.status === "error"
                    ? savedItem.error
                    : "Aguardando conexão para envio. Não é preciso fazer nada."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {savedItem.status === "sent" && savedItem.result?.id && canViewList && (
                <ButtonLink href={`/app/checklists/${savedItem.result.id}`} variant="outline" size="sm">
                  Ver checklist
                </ButtonLink>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={() => setJustSaved(null)}>
                Fechar
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Pendentes */}
      {queue.length > 0 && (
        <Card data-testid="queue-panel">
          <CardHeader
            title={`Pendentes de envio (${unsent.length})`}
            description="Checklists salvos neste aparelho e a situação da sincronização."
            actions={
              queue.some((q) => q.status === "sent") && (
                <Button type="button" variant="ghost" size="sm" onClick={() => clearSent(userId).then(refreshQueue)}>
                  Limpar enviados
                </Button>
              )
            }
          />
          <ul className="divide-y divide-ink-100">
            {queue.map((q) => (
              <li key={q.client_id} data-client-id={q.client_id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-900">
                    {q.payload.vehicle_label} · {q.payload.template_name ?? checklistKindLabels[q.payload.kind]}
                  </p>
                  <p className="text-xs text-ink-500">
                    {fmtDateTime(q.payload.performed_at)} · {q.payload.driver_name}
                    {q.photo_count ? ` · ${q.photo_count} foto(s)` : ""}
                  </p>
                  {q.error && <p className="mt-1 text-xs font-medium text-brand-700">{q.error}</p>}
                  {q.status === "sent" && q.result?.sync_notes && <p className="mt-1 text-xs text-amber-800">Conflito: {q.result.sync_notes}</p>}
                  {q.status === "sent" && q.result?.status === "duplicate" && <p className="mt-1 text-xs text-ink-500">Já havia sido recebido pelo servidor.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={q.status === "sent" && q.result?.sync_status === "conflict" ? "warning" : queueStatus[q.status][1]}>
                    {q.status === "sent" && q.result?.sync_status === "conflict" ? "Enviado com conflito" : queueStatus[q.status][0]}
                  </Badge>
                  {q.status === "sent" && q.result?.id && canViewList && (
                    <Link href={`/app/checklists/${q.result.id}`} className="text-xs font-medium text-brand-700 hover:underline">
                      Ver
                    </Link>
                  )}
                  {(q.status === "error" || q.status === "pending") && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!online || syncing}
                      onClick={async () => {
                        setSyncing(true);
                        await retryItem(q.client_id);
                        setSyncing(false);
                        refreshQueue();
                      }}
                    >
                      <CloudUpload /> Reenviar
                    </Button>
                  )}
                  {q.status !== "sent" && q.status !== "sending" && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDiscard(q)} aria-label="Descartar">
                      <Trash2 /> Descartar
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Dialog open={!!discard} onClose={() => setDiscard(null)} title="Descartar checklist?">
        <p className="text-sm text-ink-600">
          O checklist de {discard?.payload.vehicle_label} ainda não foi recebido pelo servidor. Ao descartar, as respostas, fotos e assinatura
          salvas neste aparelho serão apagadas definitivamente.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setDiscard(null)}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={async () => {
              if (discard) await removeFromQueue(discard.client_id);
              setDiscard(null);
              refreshQueue();
              toast.success("Checklist descartado.");
            }}
          >
            Descartar
          </Button>
        </div>
      </Dialog>

      {/* Sem dados */}
      {bundle.templates.length === 0 || bundle.vehicles.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardCheck}
            title={bundle.templates.length === 0 ? "Nenhum modelo de checklist ativo" : "Nenhum veículo ativo cadastrado"}
            description={
              bundle.templates.length === 0
                ? canManageTemplates
                  ? "Crie os modelos de saída e retorno antes de realizar o primeiro checklist."
                  : "Peça ao gestor da frota para cadastrar os modelos de checklist."
                : "Cadastre os veículos da frota para realizar checklists."
            }
            action={
              bundle.templates.length === 0 && canManageTemplates ? (
                <ButtonLink href="/app/checklists/modelos">Ir para modelos</ButtonLink>
              ) : bundle.vehicles.length === 0 && canManageTemplates ? (
                <ButtonLink href="/app/veiculos/novo">Cadastrar veículo</ButtonLink>
              ) : null
            }
          />
        </Card>
      ) : (
        <>
          {/* Etapas */}
          <nav aria-label="Etapas" className="flex gap-1 overflow-x-auto rounded-xl border border-ink-200 bg-white p-1">
            {STEPS.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => go(i)}
                className={cn(
                  "flex min-w-fit flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors",
                  i === step ? "bg-ink-900 text-white" : i < step ? "text-emerald-700 hover:bg-ink-50" : "text-ink-500 hover:bg-ink-50",
                )}
              >
                <span className={cn("flex size-5 items-center justify-center rounded-full text-[10px]", i === step ? "bg-white/20" : i < step ? "bg-emerald-100" : "bg-ink-100")}>
                  {i < step ? <Check className="size-3" /> : i + 1}
                </span>
                <span className={cn(i === step ? "inline" : "hidden sm:inline")}>{s}</span>
              </button>
            ))}
          </nav>

          {/* 0 - Modelo */}
          {step === 0 && (
            <Card>
              <CardHeader title="Qual checklist você vai fazer?" description="Escolha o tipo de inspeção." />
              <CardBody className="grid gap-3 sm:grid-cols-2">
                {bundle.templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTemplateId(t.id);
                      setResp({});
                      if (vehicleId && t.vehicle_types.length && !t.vehicle_types.includes(vehicle?.type ?? "")) setVehicleId("");
                    }}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all",
                      templateId === t.id ? "border-brand-600 bg-brand-50" : "border-ink-200 hover:border-ink-300",
                    )}
                  >
                    <ClipboardCheck className={cn("mt-0.5 size-6 shrink-0", templateId === t.id ? "text-brand-600" : "text-ink-400")} />
                    <span>
                      <span className="block font-semibold text-ink-900">{t.name}</span>
                      <span className="block text-xs text-ink-500">
                        {checklistKindLabels[t.kind]} · {t.items.length} itens · v{t.version}
                      </span>
                      {t.vehicle_types.length > 0 && (
                        <span className="block text-xs text-ink-500">{t.vehicle_types.map((v) => vehicleTypeLabels[v] ?? v).join(", ")}</span>
                      )}
                    </span>
                  </button>
                ))}
              </CardBody>
            </Card>
          )}

          {/* 1 - Veículo */}
          {step === 1 && (
            <Card>
              <CardHeader title="Veículo e motorista" description={`Data e hora registradas automaticamente no envio.`} />
              <CardBody className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="ck-vehicle" className="block text-xs font-semibold text-ink-700">
                    Veículo <span className="text-brand-600">*</span>
                  </label>
                  <select
                    id="ck-vehicle"
                    className="input h-12 text-base"
                    aria-invalid={showErrors && !vehicle}
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                  >
                    <option value="">Selecione o veículo</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {formatPlate(v.plate)} · {v.brand} {v.model} ({vehicleTypeLabels[v.type] ?? v.type})
                      </option>
                    ))}
                  </select>
                  {vehicle && (
                    <p className="flex items-center gap-1.5 text-xs text-ink-500">
                      <Truck className="size-3.5" /> Último hodômetro registrado: {fmtKm(vehicle.odometer_km)}
                      {vehicle.status === "maintenance" && <Badge tone="warning">Em manutenção</Badge>}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ck-odometer" className="block text-xs font-semibold text-ink-700">
                    Hodômetro atual (km) <span className="text-brand-600">*</span>
                  </label>
                  <input
                    id="ck-odometer"
                    className="input h-12 text-base tabular-nums"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    aria-invalid={showErrors && (odoNum === null || !Number.isFinite(odoNum))}
                    value={odometer}
                    onChange={(e) => setOdometer(e.target.value)}
                    placeholder={vehicle ? String(Math.round(vehicle.odometer_km)) : "Ex.: 125430"}
                  />
                  {vehicle && odoNum !== null && Number.isFinite(odoNum) && odoNum < vehicle.odometer_km && (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800">
                      <AlertTriangle className="size-3.5" /> Valor menor que o último registrado ({fmtKm(vehicle.odometer_km)}). Confira antes de continuar.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ck-driver" className="block text-xs font-semibold text-ink-700">
                    Motorista <span className="text-brand-600">*</span>
                  </label>
                  {isDriver ? (
                    bundle.currentDriver ? (
                      <p className="flex h-12 items-center rounded-lg border border-ink-200 bg-ink-50 px-3 text-base font-medium">{bundle.currentDriver.name}</p>
                    ) : (
                      <p className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-800">
                        Seu usuário não está vinculado a um cadastro de motorista. Peça ao gestor para vincular antes de enviar checklists.
                      </p>
                    )
                  ) : (
                    <>
                      <select
                        id="ck-driver"
                        className="input h-12 text-base"
                        aria-invalid={showErrors && !resolvedDriverName}
                        value={driverId}
                        onChange={(e) => setDriverId(e.target.value)}
                      >
                        <option value="">Selecione o motorista</option>
                        {bundle.drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                        <option value={OTHER}>Outro (informar nome)</option>
                      </select>
                      {driverId === OTHER && (
                        <input
                          className="input h-12 text-base"
                          placeholder="Nome do motorista"
                          aria-label="Nome do motorista"
                          maxLength={120}
                          value={driverName}
                          onChange={(e) => setDriverName(e.target.value)}
                        />
                      )}
                    </>
                  )}
                </div>
                <p className="flex items-center gap-1.5 text-xs text-ink-500">
                  <MapPin className="size-3.5" />
                  {geoState === "ok" && geo
                    ? `Localização registrada (${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)}).`
                    : geoState === "asking"
                      ? "Obtendo localização…"
                      : geoState === "denied"
                        ? "Localização não permitida (opcional)."
                        : "Localização indisponível (opcional)."}
                </p>
              </CardBody>
            </Card>
          )}

          {/* 2 - Itens */}
          {step === 2 && template && (
            <div className="space-y-4">
              <div className="sticky top-16 z-10 flex items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white/95 px-4 py-2.5 text-sm shadow-sm backdrop-blur">
                <span className="font-medium text-ink-800">
                  {answered}/{template.items.length} respondidos
                </span>
                {pendingItems.length > 0 ? (
                  <span data-testid="pending-count">
                    <Badge tone="warning">{pendingItems.length} pendente(s)</Badge>
                  </span>
                ) : (
                  <Badge tone="success">Tudo respondido</Badge>
                )}
              </div>
              {sections.map((sec) => {
                const done = sec.items.filter((i) => resp[i.id]?.status).length;
                return (
                  <Card key={sec.section}>
                    <CardHeader
                      title={sec.section}
                      description={`${done}/${sec.items.length} respondidos`}
                      actions={
                        done < sec.items.length && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => sectionOk(sec.section)}>
                            <Check /> Restantes OK
                          </Button>
                        )
                      }
                    />
                    <ul className="divide-y divide-ink-100">
                      {sec.items.map((it) => {
                        const r = resp[it.id];
                        const missing = showErrors && ((!r?.status && it.required) || (r?.status === "nok" && !r.note.trim()));
                        return (
                          <li key={it.id} data-item={it.label} className={cn("space-y-2.5 px-4 py-3.5", missing && "bg-brand-50/60")}>
                            <p className="flex flex-wrap items-center gap-1.5 text-[15px] font-medium text-ink-900">
                              {it.label}
                              {it.required && <span className="text-brand-600">*</span>}
                              {it.critical && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                                  <ShieldAlert className="size-3" /> Crítico
                                </span>
                              )}
                            </p>
                            <div className="grid grid-cols-3 gap-2">
                              {(["ok", "nok", "na"] as const).map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  aria-pressed={r?.status === s}
                                  onClick={() => setAnswer(it.id, s)}
                                  className={cn(
                                    "h-12 rounded-xl border-2 text-sm font-bold transition-all active:scale-[0.97]",
                                    r?.status === s
                                      ? s === "ok"
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : s === "nok"
                                          ? "border-brand-600 bg-brand-600 text-white"
                                          : "border-ink-600 bg-ink-600 text-white"
                                      : "border-ink-200 bg-white text-ink-700 hover:border-ink-300",
                                  )}
                                >
                                  {answerStatusLabels[s]}
                                </button>
                              ))}
                            </div>
                            {r?.status === "nok" && (
                              <textarea
                                aria-label={`Descreva o problema: ${it.label}`}
                                className="input min-h-20 text-base"
                                aria-invalid={showErrors && !r.note.trim()}
                                placeholder="Descreva o problema (obrigatório)"
                                maxLength={500}
                                value={r.note}
                                onChange={(e) => setNote(it.id, e.target.value)}
                              />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                );
              })}
            </div>
          )}

          {/* 3 - Fotos */}
          {step === 3 && (
            <Card>
              <CardHeader title="Fotos" description={`Registre avarias e o estado do veículo (opcional, até ${MAX_PHOTOS}).`} />
              <CardBody className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink-300 text-sm font-semibold text-ink-700 hover:border-brand-600 hover:text-brand-700">
                    <Camera className="size-6" /> Tirar foto
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      className="sr-only"
                      data-testid="photo-camera"
                      onChange={(e) => {
                        addPhotos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink-300 text-sm font-semibold text-ink-700 hover:border-brand-600 hover:text-brand-700">
                    <ImagePlus className="size-6" /> Da galeria
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      data-testid="photo-gallery"
                      onChange={(e) => {
                        addPhotos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                {photos.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {photos.map((p) => (
                      <div key={p.id} className="group relative aspect-square overflow-hidden rounded-lg border border-ink-200 bg-ink-50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={p.name} className="size-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removePhoto(p.id)}
                          aria-label="Remover foto"
                          className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-ink-950/70 text-white"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-ink-500">Nenhuma foto adicionada.</p>
                )}
                {issues.length > 0 && photos.length === 0 && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-800">
                    <AlertTriangle className="size-3.5" /> Recomendado: fotografe os {issues.length} problema(s) encontrados.
                  </p>
                )}
              </CardBody>
            </Card>
          )}

          {/* 4 - Assinatura */}
          {step === 4 && (
            <Card>
              <CardHeader title="Observações e assinatura" description="A assinatura confirma as informações do checklist." />
              <CardBody className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="ck-notes" className="block text-xs font-semibold text-ink-700">
                    Observações gerais
                  </label>
                  <textarea
                    id="ck-notes"
                    className="input min-h-24 text-base"
                    maxLength={2000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Opcional"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-ink-700">
                    Assinatura de {resolvedDriverName || "motorista"} <span className="text-brand-600">*</span>
                  </span>
                  <SignaturePad value={signature} onChange={setSignature} />
                  {showErrors && !signature && <p className="text-xs font-medium text-brand-700">A assinatura é obrigatória.</p>}
                </div>
              </CardBody>
            </Card>
          )}

          {/* 5 - Resumo */}
          {step === 5 && template && vehicle && (
            <Card>
              <CardHeader title="Resumo" description="Confira antes de enviar." />
              <CardBody className="space-y-4">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Checklist</dt>
                    <dd>{template.name}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Veículo</dt>
                    <dd className="font-mono font-bold">{formatPlate(vehicle.plate)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Hodômetro</dt>
                    <dd>{fmtKm(odoNum)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Motorista</dt>
                    <dd>{resolvedDriverName}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Fotos</dt>
                    <dd>{photos.length}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Localização</dt>
                    <dd>{geo ? "Registrada" : "Não registrada"}</dd>
                  </div>
                </dl>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {(["ok", "nok", "na"] as const).map((s) => (
                    <div key={s} className={cn("rounded-xl p-3", s === "ok" ? "bg-emerald-50" : s === "nok" ? "bg-brand-50" : "bg-ink-50")}>
                      <p className="font-display text-2xl font-bold tabular-nums">{template.items.filter((i) => resp[i.id]?.status === s).length}</p>
                      <p className="text-xs font-medium text-ink-600">{answerStatusLabels[s]}</p>
                    </div>
                  ))}
                </div>
                {issues.length > 0 ? (
                  <div className={cn("rounded-xl border p-3 text-sm", criticalIssues.length ? "border-brand-200 bg-brand-50" : "border-amber-200 bg-amber-50")}>
                    <p className="mb-1 flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="size-4" />
                      {criticalIssues.length
                        ? `${criticalIssues.length} problema(s) crítico(s): será aberta OS URGENTE.`
                        : "Será aberta uma ordem de serviço para os problemas."}
                    </p>
                    <ul className="list-disc space-y-0.5 pl-5">
                      {issues.map((i) => (
                        <li key={i.id}>
                          {i.section} / {i.label}
                          {i.critical && " (crítico)"}: <span className="text-ink-600">{resp[i.id]?.note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Nenhum problema apontado.</p>
                )}
                {signature && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={signature} alt="Assinatura" className="h-20 rounded-lg border border-ink-200 bg-white object-contain" />
                )}
              </CardBody>
            </Card>
          )}

          {/* Navegação */}
          <div className="sticky bottom-0 z-10 -mx-4 flex gap-2 border-t border-ink-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
            <Button type="button" variant="outline" size="lg" className="flex-1 sm:flex-none" disabled={step === 0} onClick={() => go(step - 1)}>
              <ChevronLeft /> Voltar
            </Button>
            {step < STEPS.length - 1 ? (
              <Button type="button" size="lg" className="flex-1" onClick={() => go(step + 1)}>
                Avançar <ChevronRight />
              </Button>
            ) : (
              <Button type="button" size="lg" className="flex-1" onClick={submit} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : online ? <CloudUpload /> : <CloudOff />}
                {online ? "Enviar checklist" : "Salvar para enviar depois"}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
