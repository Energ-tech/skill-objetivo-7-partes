import { ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function NoPermissionPage() {
  return (
    <Card className="mx-auto max-w-xl">
      <EmptyState
        icon={ShieldAlert}
        title="Acesso não permitido"
        description="Seu perfil não tem permissão para acessar esta área. Se precisar, solicite acesso ao administrador da sua empresa."
        action={<ButtonLink href="/app" variant="outline">Voltar ao início</ButtonLink>}
      />
    </Card>
  );
}
