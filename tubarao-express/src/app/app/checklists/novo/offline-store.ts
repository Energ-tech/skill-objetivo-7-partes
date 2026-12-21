"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { createClient } from "@/lib/supabase/client";
import type { Answer, TemplateItem } from "../shared";

// ---------------- Tipos ----------------
export type RefVehicle = { id: string; plate: string; brand: string; model: string; type: string; odometer_km: number; status: string };
export type RefTemplate = { id: string; name: string; kind: string; vehicle_types: string[]; items: TemplateItem[]; version: number };
export type RefDriver = { id: string; name: string };

export type RefBundle = {
  companyId: string;
  userId: string;
  userName: string;
  role: string;
  currentDriver: RefDriver | null;
  vehicles: RefVehicle[];
  templates: RefTemplate[];
  drivers: RefDriver[];
  generatedAt: string;
};

export type ChecklistPayload = {
  client_id: string;
  template_id: string | null;
  template_version: number | null;
  template_name: string | null;
  kind: string;
  vehicle_id: string;
  vehicle_label: string;
  driver_id: string | null;
  driver_name: string;
  odometer_km: number | null;
  performed_at: string;
  device_created_at: string;
  answers: Answer[];
  notes: string | null;
  signature_data: string;
  latitude: number | null;
  longitude: number | null;
};

export type QueueStatus = "pending" | "sending" | "sent" | "error";

export type QueueItem = {
  client_id: string;
  company_id: string;
  user_id: string;
  payload: ChecklistPayload;
  photos: { name: string; type: string; blob: Blob }[];
  photo_count: number;
  status: QueueStatus;
  error: string | null;
  attempts: number;
  created_at: string;
  updated_at: string;
  result: { id: string | null; work_order_id: string | null; status: "created" | "duplicate"; sync_status?: string; sync_notes?: string | null } | null;
};

interface Schema extends DBSchema {
  ref: { key: string; value: RefBundle };
  queue: { key: string; value: QueueItem; indexes: { by_created: string } };
}

// ---------------- Banco local ----------------
let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;
function db() {
  dbPromise ??= openDB<Schema>("tubarao-checklists", 1, {
    upgrade(d) {
      d.createObjectStore("ref");
      const q = d.createObjectStore("queue", { keyPath: "client_id" });
      q.createIndex("by_created", "created_at");
    },
  });
  return dbPromise;
}

/** Pacote de referência é guardado por usuário (aparelho pode ser compartilhado). */
export async function saveBundle(b: RefBundle) {
  await (await db()).put("ref", b, b.userId);
}
export async function loadBundle(userId: string) {
  return (await (await db()).get("ref", userId)) ?? null;
}

export async function listQueue(userId: string): Promise<QueueItem[]> {
  const all = await (await db()).getAllFromIndex("queue", "by_created");
  return all.filter((i) => i.user_id === userId).reverse();
}

export async function enqueue(item: QueueItem) {
  await (await db()).put("queue", item);
}

async function patch(clientId: string, changes: Partial<QueueItem>) {
  const d = await db();
  const cur = await d.get("queue", clientId);
  if (!cur) return null;
  const next = { ...cur, ...changes, updated_at: new Date().toISOString() };
  await d.put("queue", next);
  return next;
}

export async function removeFromQueue(clientId: string) {
  await (await db()).delete("queue", clientId);
}

export async function clearSent(userId: string) {
  const d = await db();
  for (const i of await d.getAll("queue")) if (i.user_id === userId && i.status === "sent") await d.delete("queue", i.client_id);
}

// ---------------- Sincronização ----------------
let running: Promise<void> | null = null;

class NetworkError extends Error {}

function safeName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-80);
}

async function uploadPhotos(item: QueueItem): Promise<string[]> {
  const supabase = createClient();
  const paths: string[] = [];
  for (let i = 0; i < item.photos.length; i++) {
    const p = item.photos[i];
    const path = `${item.company_id}/checklist/${item.client_id}/${i + 1}-${safeName(p.name)}`;
    let error: { message?: string; statusCode?: string | number } | null = null;
    try {
      ({ error } = await supabase.storage.from("photos").upload(path, p.blob, { contentType: p.type || "image/jpeg" }));
    } catch {
      throw new NetworkError("Sem conexão durante o envio das fotos.");
    }
    if (error) {
      const msg = String(error.message ?? "");
      // Reenvio após falha parcial: o arquivo já está no Storage.
      if (/exist|duplicate/i.test(msg) || String(error.statusCode) === "409") {
        paths.push(path);
        continue;
      }
      if (/fetch|network|Failed/i.test(msg)) throw new NetworkError("Sem conexão durante o envio das fotos.");
      throw new Error(`Falha ao enviar a foto ${i + 1}: ${msg || "erro desconhecido"}.`);
    }
    paths.push(path);
  }
  return paths;
}

async function syncOne(item: QueueItem) {
  await patch(item.client_id, { status: "sending", error: null, attempts: item.attempts + 1 });
  try {
    const photo_paths = await uploadPhotos(item);
    let res: Response;
    try {
      res = await fetch("/api/checklists/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...item.payload, photo_paths }),
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      throw new NetworkError("Sem conexão com o servidor.");
    }
    const body = (await res.json().catch(() => ({}))) as {
      status?: string;
      id?: string;
      work_order_id?: string | null;
      message?: string;
      sync_status?: string;
      sync_notes?: string | null;
    };
    if (res.ok && (body.status === "created" || body.status === "duplicate")) {
      await patch(item.client_id, {
        status: "sent",
        error: null,
        photos: [], // libera espaço: fotos já estão no Storage
        result: {
          id: body.id ?? null,
          work_order_id: body.work_order_id ?? null,
          status: body.status,
          sync_status: body.sync_status,
          sync_notes: body.sync_notes ?? null,
        },
      });
      return;
    }
    if (res.status === 401) throw new Error("Sessão expirada. Entre novamente no sistema para enviar.");
    if (res.status >= 500 || res.status === 0) throw new NetworkError(body.message ?? "Servidor indisponível. Nova tentativa automática.");
    throw new Error(body.message ?? `Envio recusado (HTTP ${res.status}).`);
  } catch (e) {
    if (e instanceof NetworkError) await patch(item.client_id, { status: "pending", error: e.message });
    else await patch(item.client_id, { status: "error", error: e instanceof Error ? e.message : "Erro inesperado." });
  }
}

/**
 * Envia todos os itens pendentes do usuário (um por vez).
 * `includeErrors` reenvia também os que falharam (botão "Sincronizar agora").
 */
export function syncQueue(userId: string, includeErrors = false): Promise<void> {
  if (running) return running;
  running = (async () => {
    try {
      const items = await listQueue(userId);
      for (const it of items.reverse()) {
        if (typeof navigator !== "undefined" && !navigator.onLine) break;
        if (it.status === "pending" || it.status === "sending" || (includeErrors && it.status === "error")) await syncOne(it);
      }
    } finally {
      running = null;
    }
  })();
  return running;
}

export async function retryItem(clientId: string) {
  const d = await db();
  const it = await d.get("queue", clientId);
  if (it && it.status !== "sent") await syncOne(it);
}

// ---------------- Fotos ----------------
/** Reduz fotos da câmera (até 1600px, JPEG) para economizar dados e armazenamento. */
export async function compressImage(file: File): Promise<{ name: string; type: string; blob: Blob }> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    if (!blob) throw new Error("toBlob");
    const base = file.name.replace(/\.[^.]+$/, "") || "foto";
    return { name: `${base}.jpg`, type: "image/jpeg", blob };
  } catch {
    return { name: file.name || "foto.jpg", type: file.type || "image/jpeg", blob: file };
  }
}
