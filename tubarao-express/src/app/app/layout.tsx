import { AppShell } from "@/components/app/app-shell";
import { requireSession, can } from "@/lib/auth";
import { NAV } from "@/lib/nav";
import { roleLabel } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const session = await requireSession();

  const sections = NAV.map((s) => ({
    section: s.section,
    items: s.items
      .filter((i) => can(session, i.module))
      .map((i) => ({ ...i, children: i.children?.filter((c) => !c.module || can(session, c.module)) })),
  })).filter((s) => s.items.length > 0);

  // Itens que dependem de permissões específicas
  for (const s of sections)
    for (const i of s.items) {
      if (i.href === "/app/checklists" && !can(session, "checklists", "create"))
        i.children = i.children?.filter((c) => c.href !== "/app/checklists/novo");
      if (i.href === "/app/checklists" && !can(session, "checklists", "edit"))
        i.children = i.children?.filter((c) => c.href !== "/app/checklists/modelos");
    }

  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("resolved_at", null)
    .is("read_at", null);

  return (
    <AppShell
      sections={sections}
      user={{ name: session.profile.full_name, email: session.email, roleLabel: roleLabel(session.profile.role) }}
      companyName={session.company.trade_name || session.company.name}
      isDemo={session.company.is_demo}
      appEnv={env.appEnv}
      alertCount={count ?? 0}
    >
      {children}
    </AppShell>
  );
}
