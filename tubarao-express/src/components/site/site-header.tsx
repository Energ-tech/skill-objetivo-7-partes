"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, LogIn, Menu, X } from "lucide-react";
import { cn } from "@/lib/format";
import { solutions } from "./solutions";

const links = [
  { href: "/#beneficios", label: "Benefícios" },
  { href: "/demonstracao", label: "Demonstração" },
  { href: "/sobre", label: "Sobre" },
  { href: "/contato", label: "Contato" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [solOpen, setSolOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);
  const [lastPath, setLastPath] = useState(pathname);

  // Fecha menus ao trocar de página.
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
    setSolOpen(false);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSolOpen(false);
        setOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setSolOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const solActive = pathname.startsWith("/solucoes");

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300",
        scrolled || open ? "border-white/10 bg-ink-950/95 backdrop-blur-md" : "border-transparent bg-ink-950",
      )}
    >
      <div className="mx-auto flex h-[72px] w-full max-w-7xl items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="shrink-0" aria-label="Tubarão Express — página inicial">
          <Image src="/brand/logo-wordmark-sm.png" alt="Tubarão Express" width={800} height={200} preload className="h-10 w-40 sm:h-11 sm:w-44" />
        </Link>

        <nav aria-label="Principal" className="hidden flex-1 items-center justify-center gap-1 lg:flex">
          <div
            ref={dropRef}
            className="relative"
            onMouseEnter={() => setSolOpen(true)}
            onMouseLeave={() => setSolOpen(false)}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a")) setSolOpen(false);
            }}
          >
            <button
              type="button"
              aria-expanded={solOpen}
              aria-haspopup="true"
              onClick={() => setSolOpen((v) => !v)}
              className={cn(
                "flex h-10 items-center gap-1 rounded-md px-3 text-sm font-medium transition-colors",
                solActive ? "text-white" : "text-ink-300 hover:text-white",
              )}
            >
              Soluções
              <ChevronDown className={cn("size-4 transition-transform", solOpen && "rotate-180")} />
            </button>
            <div
              className={cn(
                "absolute left-1/2 top-full w-[560px] -translate-x-1/2 pt-3 transition-all duration-200",
                solOpen ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0",
              )}
            >
              <div className="overflow-hidden rounded-xl border border-ink-200 bg-white shadow-2xl shadow-black/30">
                <div className="grid grid-cols-2 gap-1 p-3">
                  {solutions.map((s) => (
                    <Link
                      key={s.slug}
                      href={`/solucoes/${s.slug}`}
                      className={cn(
                        "group flex gap-3 rounded-lg p-3 transition-colors hover:bg-ink-50",
                        pathname === `/solucoes/${s.slug}` && "bg-ink-50",
                      )}
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-ink-950 text-white transition-colors group-hover:bg-brand-600">
                        <s.icon className="size-4" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-ink-900">{s.menuLabel}</span>
                        <span className="mt-0.5 block text-xs leading-snug text-ink-500">{s.menuDescription}</span>
                      </span>
                    </Link>
                  ))}
                  <Link href="/#solucoes" className="flex flex-col justify-center rounded-lg bg-ink-950 p-3 text-white transition-colors hover:bg-ink-800">
                    <span className="text-sm font-semibold">Plataforma completa</span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-ink-300">
                      Ver todos os módulos <ArrowRight className="size-3" />
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "flex h-10 items-center rounded-md px-3 text-sm font-medium transition-colors",
                pathname === l.href ? "text-white" : "text-ink-300 hover:text-white",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Link
            href="/login"
            className="inline-flex h-10 items-center gap-2 rounded-md px-3.5 text-sm font-medium text-ink-200 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogIn className="size-4" />
            Acessar sistema
          </Link>
          <Link
            href="/contato"
            className="inline-flex h-10 items-center rounded-md bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            Solicitar demonstração
          </Link>
        </div>

        <button
          type="button"
          className="ml-auto grid size-10 place-items-center rounded-md text-white hover:bg-white/10 lg:hidden"
          aria-label={open ? "Fechar menu" : "Abrir menu"}
          aria-expanded={open}
          aria-controls="menu-mobile"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {/* Menu mobile */}
      <div
        id="menu-mobile"
        className={cn(
          "fixed inset-x-0 bottom-0 top-[72px] overflow-y-auto bg-ink-950 transition-all duration-300 lg:hidden",
          open ? "visible opacity-100" : "invisible opacity-0",
        )}
      >
        <nav
          aria-label="Menu móvel"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
          className="flex min-h-full flex-col px-5 pb-8 pt-4">
          <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500">Soluções</p>
          <div className="mt-2 grid gap-1">
            {solutions.map((s) => (
              <Link
                key={s.slug}
                href={`/solucoes/${s.slug}`}
                className="flex items-center gap-3 rounded-lg px-1 py-2.5 text-white hover:bg-white/5"
              >
                <span className="grid size-9 place-items-center rounded-md bg-white/5 text-brand-500">
                  <s.icon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{s.name}</span>
                  <span className="block text-xs text-ink-400">{s.menuDescription}</span>
                </span>
              </Link>
            ))}
          </div>
          <div className="my-4 h-px bg-white/10" />
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-1 py-3 text-base font-medium text-ink-100 hover:bg-white/5">
              {l.label}
            </Link>
          ))}
          <div className="mt-auto grid gap-2 pt-8">
            <Link href="/contato" className="flex h-12 items-center justify-center rounded-md bg-brand-600 text-sm font-semibold text-white">
              Solicitar demonstração
            </Link>
            <Link
              href="/login"
              className="flex h-12 items-center justify-center gap-2 rounded-md border border-white/15 text-sm font-semibold text-white"
            >
              <LogIn className="size-4" />
              Acessar sistema
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
