import Image from "next/image";
import { Lock } from "lucide-react";
import { cn } from "@/lib/format";

/** Moldura de navegador para telas reais do sistema (1440x900). */
export function BrowserFrame({
  src,
  alt,
  label,
  preload,
  dark,
  className,
}: {
  src: string;
  alt: string;
  label?: string;
  preload?: boolean;
  dark?: boolean;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "overflow-hidden rounded-xl border shadow-2xl",
        dark ? "border-white/10 bg-ink-850 shadow-black/50" : "border-ink-200 bg-ink-100 shadow-ink-900/15",
        className,
      )}
    >
      <div className={cn("flex h-9 items-center gap-3 border-b px-3.5", dark ? "border-white/10" : "border-ink-200")}>
        <div className="flex gap-1.5" aria-hidden>
          <span className={cn("size-2.5 rounded-full", dark ? "bg-white/15" : "bg-ink-300")} />
          <span className={cn("size-2.5 rounded-full", dark ? "bg-white/15" : "bg-ink-300")} />
          <span className={cn("size-2.5 rounded-full", dark ? "bg-white/15" : "bg-ink-300")} />
        </div>
        <div
          className={cn(
            "mx-auto flex h-6 min-w-0 max-w-xs flex-1 items-center justify-center gap-1.5 rounded px-3 text-[11px]",
            dark ? "bg-white/5 text-ink-400" : "bg-white text-ink-500",
          )}
        >
          <Lock className="size-3 shrink-0" aria-hidden />
          <span className="truncate">Tubarão Express{label ? ` · ${label}` : ""}</span>
        </div>
        <div className="w-[42px]" aria-hidden />
      </div>
      <Image
        src={src}
        alt={alt}
        width={1440}
        height={900}
        preload={preload}
        sizes="(min-width: 1280px) 760px, (min-width: 1024px) 60vw, 100vw"
        className="block h-auto w-full"
      />
    </figure>
  );
}

/** Moldura de celular para a tela mobile (390x844). */
export function PhoneFrame({ src, alt, className, preload }: { src: string; alt: string; className?: string; preload?: boolean }) {
  return (
    <figure
      className={cn(
        "relative mx-auto w-full max-w-[280px] rounded-[2.6rem] border border-white/10 bg-ink-950 p-2.5 shadow-2xl shadow-black/40 ring-1 ring-ink-800",
        className,
      )}
    >
      <div className="relative overflow-hidden rounded-[2.1rem] bg-white">
        <div aria-hidden className="absolute left-1/2 top-2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-ink-950" />
        <Image src={src} alt={alt} width={390} height={844} preload={preload} sizes="280px" className="block h-auto w-full" />
      </div>
    </figure>
  );
}
