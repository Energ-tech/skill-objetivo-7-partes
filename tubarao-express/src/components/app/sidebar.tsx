"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell, BarChart3, CircleDot, ClipboardCheck, Fuel, FileWarning, History, IdCard, LayoutDashboard,
  Plug, Settings, ShieldCheck, Truck, Users, Wrench, X, ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/format";
import type { NavIcon, NavItem } from "@/lib/nav";

const ICONS: Record<NavIcon, typeof Truck> = {
  dashboard: LayoutDashboard, truck: Truck, users: Users, tire: CircleDot, fine: FileWarning, wrench: Wrench,
  checklist: ClipboardCheck, fuel: Fuel, report: BarChart3, bell: Bell, settings: Settings, shield: ShieldCheck,
  history: History, plug: Plug, id: IdCard,
};

export function Sidebar({
  sections,
  companyName,
  open,
  onClose,
  alertCount,
}: {
  sections: { section: string; items: NavItem[] }[];
  companyName: string;
  open: boolean;
  onClose: () => void;
  alertCount: number;
}) {
  const pathname = usePathname();
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <>
      <div
        className={cn("fixed inset-0 z-30 bg-ink-950/60 backdrop-blur-sm transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={onClose}
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-68 flex-col bg-ink-950 text-ink-300 transition-transform duration-300 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="relative flex h-16 items-center justify-between border-b border-white/5 px-4">
          <Link href="/app" className="block">
            <Image src="/brand/logo-wordmark-sm.png" alt="Tubarão Express" width={168} height={42} priority className="h-10 w-auto" />
          </Link>
          <button className="rounded-md p-1.5 text-ink-400 hover:bg-white/5 lg:hidden" onClick={onClose} aria-label="Fechar menu">
            <X className="size-5" />
          </button>
          <div className="absolute inset-x-0 -bottom-px h-px bg-gradient-to-r from-transparent via-brand-600/60 to-transparent" />
        </div>
        <div className="px-4 pt-4">
          <div className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-500">Empresa</p>
            <p className="truncate text-sm font-medium text-white">{companyName}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {sections.map((s) => (
            <div key={s.section}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-ink-500">{s.section}</p>
              <ul className="space-y-0.5">
                {s.items.map((item) => (
                  <NavEntry key={item.href} item={item} pathname={pathname} badge={item.href === "/app/alertas" ? alertCount : 0} />
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/5 px-5 py-3 text-[11px] text-ink-500">© {new Date().getFullYear()} Tubarão Express</div>
      </aside>
    </>
  );
}

function NavEntry({ item, pathname, badge }: { item: NavItem; pathname: string; badge: number }) {
  const Icon = ICONS[item.icon];
  const active = item.href === "/app" ? pathname === "/app" : pathname === item.href || pathname.startsWith(item.href + "/");
  const [expanded, setExpanded] = useState(active);
  useEffect(() => {
    if (active) setExpanded(true);
  }, [active]);
  const hasChildren = item.children && item.children.length > 1;

  return (
    <li>
      <div className="flex items-center">
        <Link
          href={item.href}
          className={cn(
            "group relative flex flex-1 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            active ? "bg-white/[0.07] text-white" : "text-ink-300 hover:bg-white/[0.04] hover:text-white",
          )}
        >
          {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-brand-600" />}
          <Icon className={cn("size-[18px] shrink-0", active ? "text-brand-500" : "text-ink-500 group-hover:text-ink-300")} />
          <span className="flex-1">{item.label}</span>
          {badge > 0 && (
            <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </Link>
        {hasChildren && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="ml-0.5 rounded-md p-1.5 text-ink-500 hover:bg-white/5 hover:text-white"
            aria-label={expanded ? "Recolher" : "Expandir"}
          >
            <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} />
          </button>
        )}
      </div>
      {hasChildren && expanded && (
        <ul className="ml-[22px] mt-0.5 space-y-0.5 border-l border-white/10 pl-3 animate-fade-in">
          {item.children!.map((c) => {
            const childActive = pathname === c.href || (c.href !== item.href && pathname.startsWith(c.href + "/"));
            return (
              <li key={c.href}>
                <Link
                  href={c.href}
                  className={cn("block rounded-md px-2.5 py-1.5 text-[13px] transition-colors", childActive ? "text-white" : "text-ink-400 hover:text-white")}
                >
                  {c.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
