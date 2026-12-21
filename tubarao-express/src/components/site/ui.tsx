import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/format";

export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-7xl px-5 sm:px-8", className)} {...props} />;
}

/** Rótulo acima dos títulos, com o traço diagonal da marca. */
export function Eyebrow({ children, dark, className }: { children: ReactNode; dark?: boolean; className?: string }) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.18em]",
        dark ? "text-brand-400" : "text-brand-700",
        className,
      )}
    >
      <span aria-hidden className="inline-flex gap-[3px]">
        <span className="h-3 w-[3px] -skew-x-[20deg] bg-brand-600" />
        <span className="h-3 w-[3px] -skew-x-[20deg] bg-brand-600/60" />
      </span>
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  dark,
  align = "left",
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  dark?: boolean;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <Eyebrow dark={dark}>{eyebrow}</Eyebrow>}
      <h2
        className={cn(
          "mt-4 text-3xl font-bold leading-[1.1] sm:text-4xl lg:text-[2.75rem]",
          dark ? "text-white" : "text-ink-950",
        )}
      >
        {title}
      </h2>
      {description && (
        <p className={cn("mt-5 text-base leading-relaxed sm:text-lg", dark ? "text-ink-300" : "text-ink-600")}>
          {description}
        </p>
      )}
    </div>
  );
}

const ctaVariants = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 shadow-lg shadow-brand-950/20",
  light: "bg-white text-ink-950 hover:bg-ink-100",
  outlineDark: "border border-white/20 text-white hover:border-white/40 hover:bg-white/5",
  outline: "border border-ink-300 text-ink-900 hover:border-ink-400 hover:bg-ink-50",
  dark: "bg-ink-950 text-white hover:bg-ink-800",
};

export function CtaLink({
  variant = "primary",
  arrow,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof ctaVariants; arrow?: boolean }) {
  return (
    <Link
      className={cn(
        "group inline-flex h-12 items-center justify-center gap-2 rounded-md px-6 text-sm font-semibold transition-all active:scale-[0.98]",
        ctaVariants[variant],
        className,
      )}
      {...props}
    >
      {children}
      {arrow && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />}
    </Link>
  );
}

/** Linhas de velocidade inspiradas no logotipo (decorativo). */
export function SpeedLines({ className, flip }: { className?: string; flip?: boolean }) {
  const lines = [
    { top: "8%", w: "62%", o: 0.9 },
    { top: "22%", w: "40%", o: 0.5 },
    { top: "36%", w: "78%", o: 0.75 },
    { top: "52%", w: "30%", o: 0.35 },
    { top: "66%", w: "55%", o: 0.6 },
    { top: "82%", w: "24%", o: 0.3 },
  ];
  return (
    <div aria-hidden className={cn("pointer-events-none absolute", flip && "-scale-x-100", className)}>
      {lines.map((l, i) => (
        <span
          key={i}
          className="absolute right-0 h-[2px] bg-gradient-to-l from-brand-600 to-transparent"
          style={{ top: l.top, width: l.w, opacity: l.o }}
        />
      ))}
    </div>
  );
}

/** Faixas diagonais vermelhas, como nas bordas do banner da marca. */
export function DiagonalAccent({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute overflow-hidden", className)}>
      <div className="absolute -right-24 top-0 h-full w-40 -skew-x-[28deg] bg-gradient-to-b from-brand-600 to-brand-800" />
      <div className="absolute -right-4 top-0 h-full w-6 -skew-x-[28deg] bg-brand-600/50" />
      <div className="absolute right-12 top-0 h-full w-[3px] -skew-x-[28deg] bg-brand-500/40" />
    </div>
  );
}

/** Fundo escuro padrão das seções de destaque. */
export function DarkBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_75%_10%,rgba(227,6,19,0.16),transparent_70%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
    </div>
  );
}
