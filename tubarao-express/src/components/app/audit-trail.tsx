import { History } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";

const ACTION_LABEL: Record<string, string> = {
  INSERT: "criou o registro",
  UPDATE: "alterou",
  DELETE: "excluiu",
  CUSTOM: "",
  EXPORT: "exportou",
  LOGIN: "entrou",
};

const HIDDEN = new Set(["updated_at", "created_at", "company_id", "id"]);

function show(v: unknown) {
  if (v === null || v === undefined || v === "") return "vazio";
  if (typeof v === "object") return JSON.stringify(v).slice(0, 80);
  return String(v).slice(0, 80);
}

/** Histórico de alterações de um registro (trilha de auditoria). */
export async function AuditTrail({
  table,
  recordId,
  fieldLabels = {},
  extraTables = [],
}: {
  table: string;
  recordId: string;
  fieldLabels?: Record<string, string>;
  extraTables?: string[];
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, user_name, action, changed_fields, old_data, new_data, description, created_at, table_name")
    .in("table_name", [table, ...extraTables])
    .eq("record_id", recordId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <Card>
      <CardHeader title="Histórico de alterações" description="Registro automático de quem alterou o quê e quando." />
      {error ? (
        <p className="px-5 py-6 text-sm text-ink-500">Seu perfil não tem acesso à auditoria.</p>
      ) : !data || data.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-6 text-sm text-ink-500">
          <History className="size-4" /> Nenhuma alteração registrada.
        </div>
      ) : (
        <ol className="relative space-y-4 px-5 py-5">
          {data.map((log) => {
            const fields = (log.changed_fields ?? []).filter((f: string) => !HIDDEN.has(f));
            return (
              <li key={log.id} className="relative border-l-2 border-ink-100 pl-4">
                <span className="absolute -left-[5px] top-1.5 size-2 rounded-full bg-brand-600" />
                <p className="text-sm text-ink-800">
                  <strong className="font-semibold">{log.user_name ?? "Sistema"}</strong> {ACTION_LABEL[log.action] ?? log.action}
                  {log.description ? ` ${log.description}` : ""}
                </p>
                {log.action === "UPDATE" && fields.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-ink-500">
                    {fields.slice(0, 8).map((f: string) => (
                      <li key={f}>
                        <span className="font-medium text-ink-700">{fieldLabels[f] ?? f}</span>: {show(log.old_data?.[f])} → {show(log.new_data?.[f])}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-0.5 text-[11px] text-ink-400">{fmtDateTime(log.created_at)}</p>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
