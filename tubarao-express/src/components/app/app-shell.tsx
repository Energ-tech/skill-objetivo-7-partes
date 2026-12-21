"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bell, LogOut, Menu, UserRound, FlaskConical, ChevronDown } from "lucide-react";
import { Sidebar } from "./sidebar";
import type { NavItem } from "@/lib/nav";
import { cn } from "@/lib/format";
import { signOut } from "@/app/app/session-actions";

export function AppShell({
  children,
  sections,
  user,
  companyName,
  isDemo,
  appEnv,
  alertCount,
}: {
  children: ReactNode;
  sections: { section: string; items: NavItem[] }[];
  user: { name: string; email: string | null; roleLabel: string };
  companyName: string;
  isDemo: boolean;
  appEnv: string;
  alertCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen">
      <Sidebar sections={sections} companyName={companyName} open={open} onClose={() => setOpen(false)} alertCount={alertCount} />
      <div className="lg:pl-68">
        {isDemo && (
          <div className="flex items-center justify-center gap-2 bg-amber-400 px-4 py-1.5 text-center text-xs font-semibold text-amber-950">
            <FlaskConical className="size-3.5" />
            AMBIENTE DE DEMONSTRAÇÃO — os dados exibidos são fictícios e servem apenas para apresentação.
          </div>
        )}
        {!isDemo && appEnv === "staging" && (
          <div className="bg-sky-600 px-4 py-1 text-center text-xs font-semibold text-white">AMBIENTE DE TESTES (HOMOLOGAÇÃO)</div>
        )}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ink-200/70 bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink-600 hover:bg-ink-100 lg:hidden" aria-label="Abrir menu">
            <Menu className="size-5" />
          </button>
          <div className="flex-1" />
          <Link href="/app/alertas" className="relative rounded-lg p-2 text-ink-600 hover:bg-ink-100" aria-label="Alertas">
            <Bell className="size-5" />
            {alertCount > 0 && (
              <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold leading-4 text-white">
                {alertCount > 9 ? "9+" : alertCount}
              </span>
            )}
          </Link>
          <div className="relative">
            <button onClick={() => setMenu((v) => !v)} className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-ink-100" aria-haspopup="menu" aria-expanded={menu}>
              <span className="flex size-8 items-center justify-center rounded-full bg-ink-900 text-xs font-bold text-white ring-2 ring-brand-600/30">{initials}</span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-40 truncate text-sm font-semibold leading-tight text-ink-900">{user.name}</span>
                <span className="block text-[11px] leading-tight text-ink-500">{user.roleLabel}</span>
              </span>
              <ChevronDown className="size-4 text-ink-400" />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div role="menu" className="absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-xl border border-ink-200 bg-white shadow-xl animate-slide-up">
                  <div className="border-b border-ink-100 px-4 py-3">
                    <p className="truncate text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-xs text-ink-500">{user.email}</p>
                  </div>
                  <Link href="/app/perfil" onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-ink-50">
                    <UserRound className="size-4 text-ink-500" /> Meu perfil
                  </Link>
                  <form action={signOut}>
                    <button className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-brand-700 hover:bg-brand-50">
                      <LogOut className="size-4" /> Sair
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </header>
        <main className={cn("mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8")}>{children}</main>
      </div>
    </div>
  );
}
