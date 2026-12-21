"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

/** Mostra a mensagem de boas-vindas uma vez (?bemvindo=1) e limpa a URL. */
export function WelcomeToast({ companyName }: { companyName: string }) {
  const done = useRef(false);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    toast.success(`Bem-vindo ao Tubarão Express!`, {
      description: `A conta da ${companyName} foi criada. Siga os primeiros passos para configurar sua frota.`,
      duration: 8000,
    });
    router.replace(pathname, { scroll: false });
  }, [companyName, pathname, router]);
  return null;
}
