"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerAttachment } from "@/lib/storage/actions";
import { buttonClass } from "@/components/ui/button";

const MAX = 15 * 1024 * 1024;
const ACCEPT = "image/*,application/pdf,.xml,.doc,.docx,.xls,.xlsx";

export function safeFileName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-120);
}

/** Envia arquivos direto ao Supabase Storage e registra o anexo. */
export function FileUpload({
  companyId,
  entityType,
  entityId,
  category,
  bucket = "documents",
  label = "Anexar arquivo",
  accept = ACCEPT,
}: {
  companyId: string;
  entityType: "vehicle" | "vehicle_document" | "tire" | "fine" | "work_order" | "checklist" | "fuel_entry" | "driver";
  entityId: string;
  category?: string;
  bucket?: "documents" | "photos";
  label?: string;
  accept?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    const supabase = createClient();
    let okCount = 0;
    for (const file of Array.from(files)) {
      if (file.size > MAX) {
        toast.error(`${file.name}: arquivo acima de 15 MB.`);
        continue;
      }
      const path = `${companyId}/${entityType}/${entityId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type || undefined });
      if (error) {
        toast.error(`Falha ao enviar ${file.name}.`);
        continue;
      }
      const res = await registerAttachment({
        entity_type: entityType,
        entity_id: entityId,
        category,
        bucket,
        path,
        file_name: file.name.slice(0, 250),
        mime_type: file.type || undefined,
        size_bytes: file.size,
      });
      if (res.ok) okCount++;
      else toast.error(res.message);
    }
    setBusy(false);
    if (ref.current) ref.current.value = "";
    if (okCount > 0) {
      toast.success(okCount === 1 ? "Arquivo anexado." : `${okCount} arquivos anexados.`);
      router.refresh();
    }
  }

  return (
    <>
      <input ref={ref} type="file" multiple accept={accept} className="hidden" onChange={(e) => onFiles(e.target.files)} />
      <button type="button" disabled={busy} onClick={() => ref.current?.click()} className={buttonClass({ variant: "outline", size: "sm" })}>
        {busy ? <Loader2 className="animate-spin" /> : <Upload />}
        {busy ? "Enviando…" : label}
      </button>
    </>
  );
}
