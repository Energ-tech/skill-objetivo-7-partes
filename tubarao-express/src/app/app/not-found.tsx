import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AppNotFound() {
  return (
    <Card className="mx-auto max-w-xl">
      <EmptyState
        icon={SearchX}
        title="Registro não encontrado"
        description="O item que você procura não existe, foi removido ou pertence a outra empresa."
        action={<ButtonLink href="/app" variant="outline">Voltar ao início</ButtonLink>}
      />
    </Card>
  );
}
