"use client";

import { AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card className="mx-auto max-w-xl">
      <EmptyState
        icon={AlertTriangle}
        title="Algo deu errado"
        description="Não foi possível carregar esta página. Tente novamente; se o problema continuar, fale com o suporte."
        action={<Button onClick={reset}>Tentar novamente</Button>}
      />
    </Card>
  );
}
