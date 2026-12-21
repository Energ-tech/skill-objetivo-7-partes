import { FileText, ImageIcon, Paperclip, Trash2 } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { listAttachments } from "@/lib/storage/server";
import { deleteAttachment } from "@/lib/storage/actions";
import { fmtDateTime } from "@/lib/format";
import { FileUpload } from "./file-upload";

/** Bloco de anexos reutilizável (notificações, comprovantes, notas fiscais, fotos...). */
export async function Attachments({
  companyId,
  entityType,
  entityId,
  title = "Anexos e documentos",
  description = "PDF, imagens e planilhas de até 15 MB.",
  canUpload = true,
  canDelete = true,
  revalidate,
  category,
}: {
  companyId: string;
  entityType: Parameters<typeof FileUpload>[0]["entityType"];
  entityId: string;
  title?: string;
  description?: string;
  canUpload?: boolean;
  canDelete?: boolean;
  revalidate?: string;
  category?: string;
}) {
  const rows = await listAttachments(entityType, entityId);
  return (
    <Card>
      <CardHeader
        title={title}
        description={description}
        actions={canUpload && <FileUpload companyId={companyId} entityType={entityType} entityId={entityId} category={category} />}
      />
      {rows.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-6 text-sm text-ink-500">
          <Paperclip className="size-4" /> Nenhum arquivo anexado.
        </div>
      ) : (
        <ul className="divide-y divide-ink-100">
          {rows.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-3">
              {a.mime_type?.startsWith("image/") ? (
                <ImageIcon className="size-5 shrink-0 text-ink-400" />
              ) : (
                <FileText className="size-5 shrink-0 text-ink-400" />
              )}
              <div className="min-w-0 flex-1">
                {a.url ? (
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium text-ink-900 hover:text-brand-700">
                    {a.file_name}
                  </a>
                ) : (
                  <span className="block truncate text-sm">{a.file_name}</span>
                )}
                <p className="text-xs text-ink-500">
                  {fmtDateTime(a.created_at)}
                  {a.size_bytes ? ` · ${(a.size_bytes / 1024).toFixed(0)} KB` : ""}
                  {a.category ? ` · ${a.category}` : ""}
                </p>
              </div>
              {canDelete && (
                <ConfirmAction
                  action={deleteAttachment.bind(null, a.id, revalidate)}
                  title="Remover anexo?"
                  description={`O arquivo "${a.file_name}" será removido definitivamente.`}
                  confirmLabel="Remover"
                  variant="ghost"
                  size="icon"
                >
                  <Trash2 className="text-ink-400" />
                </ConfirmAction>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
