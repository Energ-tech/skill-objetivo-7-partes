import Image from "next/image";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink-950 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute -left-40 top-1/3 h-[520px] w-[520px] rounded-full bg-brand-600/20 blur-[120px]" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_60%,rgba(227,6,19,0.18)_60.2%,transparent_75%)]" />
        <Link href="/" className="relative">
          <Image src="/brand/logo-wordmark-sm.png" alt="Tubarão Express" width={260} height={65} className="h-16 w-auto" priority />
        </Link>
        <div className="relative max-w-lg">
          <h2 className="font-display text-4xl font-bold leading-tight text-white">
            Sua frota sob controle, <span className="text-brand-500">do pneu à multa.</span>
          </h2>
          <ul className="mt-8 space-y-3 text-ink-300">
            {[
              "Custo por km de cada pneu e de cada veículo",
              "Multas com prazos de pagamento e indicação de condutor",
              "Ordens de serviço e preventivas por km e por data",
              "Checklist no celular, mesmo sem internet",
            ].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <CheckCircle2 className="size-5 text-brand-500" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-ink-500">© {new Date().getFullYear()} Tubarão Express · Gestão de frotas</p>
      </div>
      <div className="flex flex-col items-center justify-center bg-white px-6 py-12">
        <Link href="/" className="mb-8 rounded-xl bg-ink-950 px-4 py-3 lg:hidden">
          <Image src="/brand/logo-wordmark-sm.png" alt="Tubarão Express" width={200} height={50} className="h-10 w-auto" />
        </Link>
        <div className="w-full max-w-sm animate-slide-up">{children}</div>
      </div>
    </div>
  );
}
