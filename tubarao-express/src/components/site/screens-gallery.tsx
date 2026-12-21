"use client";

import { useState } from "react";
import { cn } from "@/lib/format";
import { BrowserFrame } from "./frames";

export const systemScreens = [
  { key: "dashboard", label: "Dashboard", src: "/screens/dashboard.png", caption: "Indicadores da frota, custos do período e alertas que exigem ação." },
  { key: "veiculos", label: "Veículos", src: "/screens/veiculos.png", caption: "Cadastro da frota com status operacional, documentação e composições." },
  { key: "pneus", label: "Pneus", src: "/screens/pneus.png", caption: "Pneus por número de fogo, posição no veículo, sulco e CPK." },
  { key: "multas", label: "Multas", src: "/screens/multas.png", caption: "Infrações com prazos de indicação de condutor e de pagamento." },
  { key: "manutencao", label: "Manutenção", src: "/screens/manutencao.png", caption: "Ordens de serviço numeradas, planos preventivos, peças e custos." },
  { key: "abastecimento", label: "Abastecimento", src: "/screens/abastecimento.png", caption: "Consumo km/L, custo por km e alertas de abastecimento fora do padrão." },
  { key: "relatorios", label: "Relatórios", src: "/screens/relatorios.png", caption: "Relatórios por módulo com exportação para Excel e PDF." },
] as const;

/** Galeria com abas das telas reais do sistema. */
export function ScreensGallery({ dark }: { dark?: boolean }) {
  const [active, setActive] = useState(0);
  const screen = systemScreens[active];
  return (
    <div>
      <div
        role="tablist"
        aria-label="Telas do sistema"
        className={cn(
          "-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0",
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {systemScreens.map((s, i) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            id={`tela-${s.key}`}
            aria-selected={i === active}
            aria-controls="tela-painel"
            onClick={() => setActive(i)}
            className={cn(
              "h-10 shrink-0 rounded-md px-4 text-sm font-medium transition-colors",
              i === active
                ? "bg-brand-600 text-white"
                : dark
                  ? "text-ink-300 hover:bg-white/5 hover:text-white"
                  : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div id="tela-painel" role="tabpanel" aria-labelledby={`tela-${screen.key}`} className="mt-8">
        <p className={cn("mb-5 text-center text-sm", dark ? "text-ink-400" : "text-ink-500")}>{screen.caption}</p>
        <BrowserFrame
          key={screen.key}
          src={screen.src}
          alt={`Tela de ${screen.label} do sistema Tubarão Express`}
          label={screen.label}
          dark={dark}
          className="mx-auto max-w-5xl animate-fade-in"
        />
      </div>
    </div>
  );
}
