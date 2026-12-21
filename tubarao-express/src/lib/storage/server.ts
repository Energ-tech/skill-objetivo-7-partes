import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface AttachmentRow {
  id: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  category: string | null;
  created_at: string;
  bucket: string;
  path: string;
  url: string | null;
}

/** Lista anexos de uma entidade com URLs assinadas (válidas por 1 hora). */
export async function listAttachments(entityType: string, entityId: string): Promise<AttachmentRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("attachments")
    .select("id, file_name, mime_type, size_bytes, category, created_at, bucket, path")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .order("created_at", { ascending: false });
  return signRows(data ?? []);
}

export async function signRows<T extends { bucket: string; path: string }>(rows: T[]): Promise<(T & { url: string | null })[]> {
  const supabase = await createClient();
  return Promise.all(
    rows.map(async (r) => {
      const { data } = await supabase.storage.from(r.bucket).createSignedUrl(r.path, 3600);
      return { ...r, url: data?.signedUrl ?? null };
    }),
  );
}

export async function signedUrl(bucket: string, path: string | null | undefined) {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
