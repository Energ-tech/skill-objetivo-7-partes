"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Loader2, Truck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { setVehiclePhoto } from "../actions";
import { safeFileName } from "@/components/app/file-upload";

export function VehiclePhoto({ vehicleId, companyId, url, canEdit }: { vehicleId: string; companyId: string; url: string | null; canEdit: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Selecione uma imagem.");
    if (file.size > 10 * 1024 * 1024) return toast.error("Imagem acima de 10 MB.");
    setBusy(true);
    const path = `${companyId}/vehicle/${vehicleId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error } = await createClient().storage.from("photos").upload(path, file, { contentType: file.type });
    if (error) {
      setBusy(false);
      return toast.error("Falha ao enviar a foto.");
    }
    const res = await setVehiclePhoto(vehicleId, path);
    setBusy(false);
    if (res.ok) {
      toast.success(res.message);
      router.refresh();
    } else toast.error(res.message);
  }

  return (
    <div className="group relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-ink-200 bg-gradient-to-br from-ink-900 to-ink-800 sm:w-56">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Foto do veículo" className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center">
          <Truck className="size-14 text-ink-600" />
        </div>
      )}
      {canEdit && (
        <>
          <input ref={ref} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <button
            type="button"
            onClick={() => ref.current?.click()}
            disabled={busy}
            className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-ink-900 shadow backdrop-blur hover:bg-white"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}
            {url ? "Trocar foto" : "Adicionar foto"}
          </button>
        </>
      )}
    </div>
  );
}
