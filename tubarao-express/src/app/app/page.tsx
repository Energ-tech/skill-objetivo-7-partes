import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";

export default async function DashboardPage() {
  const session = await requireSession();
  return <PageHeader title={`Olá, ${session.profile.full_name.split(" ")[0]}`} description="Dashboard em construção." />;
}
