"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  MapPin,
  Menu,
  X,
  Zap,
} from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Network Overview",
    desc: "Executive & seasonal summary",
    icon: Activity,
  },
  {
    href: "/stations",
    label: "Station Intelligence",
    desc: "8,506 stations & O/E explorer",
    icon: MapPin,
  },
  {
    href: "/models",
    label: "Model Performance",
    desc: "NB2 vs. Poisson evaluation",
    icon: BarChart3,
  },
  {
    href: "/validation",
    label: "Model Validation",
    desc: "CV, holdout & Azure parity",
    icon: CheckCircle2,
  },
  {
    href: "/methodology",
    label: "Methodology",
    desc: "Technical specifications",
    icon: BookOpen,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B101B] border-r border-slate-800/90">
      <div>
        <div className="flex h-14 items-center gap-2.5 px-4 border-b border-slate-800/90">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-teal-500/15 border border-teal-500/40 text-teal-400">
            <Zap className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold tracking-wide text-slate-100 uppercase">
              EV Network Intel
            </div>
            <div className="truncate text-[10px] text-slate-400 font-mono">
              PHASE 3 · AZURE ML
            </div>
          </div>
        </div>

        <div className="px-2.5 py-4">
          <div className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Analytics Workspace
          </div>
          <nav className="space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`group flex items-start gap-2.5 rounded px-2.5 py-2 transition-colors border ${
                    active
                      ? "bg-teal-500/10 border-teal-500/30 text-teal-300"
                      : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 mt-0.5 ${
                      active ? "text-teal-400" : "text-slate-500 group-hover:text-slate-300"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium leading-tight">{item.label}</div>
                    <div className="text-[10px] text-slate-500 leading-tight mt-0.5 truncate">
                      {item.desc}
                    </div>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="border-t border-slate-800/90 p-3.5 space-y-2 text-[11px]">
        <div className="flex items-center justify-between text-slate-400">
          <span>Dataset Scope</span>
          <span className="font-mono text-slate-200">Jan &amp; Jul 2025</span>
        </div>
        <div className="flex items-center justify-between text-slate-400">
          <span>Stations</span>
          <span className="font-mono text-slate-200">8,506 (6,124 elig.)</span>
        </div>
        <div className="flex items-center justify-between text-slate-400">
          <span>Azure Parity</span>
          <span className="font-mono text-emerald-400 font-medium">IDENTICAL</span>
        </div>
        <div className="pt-1.5 border-t border-slate-800/70 text-[10px] text-slate-500 leading-relaxed">
          Historical analytics platform. Not a real-time monitoring feed.
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#090D16] text-slate-100">
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-2.5 top-3.5 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 border-b border-slate-800/90 bg-[#0B101B]/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex items-center justify-center rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <span className="text-sm font-semibold tracking-tight text-slate-100 truncate block">
                EV Charging Network Intelligence
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-slate-300 font-mono">
              <Clock className="h-3 w-3 text-teal-400" />
              HISTORICAL · JAN &amp; JUL 2025
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300 font-mono">
              PARITY: IDENTICAL
            </span>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>

        <footer className="border-t border-slate-800/80 bg-[#0B101B] px-4 sm:px-6 lg:px-8 py-3.5 text-[11px] text-slate-500">
          <div className="mx-auto max-w-[1440px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5">
            <span>
              EV Charging Network Intelligence · 8,506 stations · 10,526,856 station-day-hour cells
            </span>
            <span className="font-mono text-slate-400">
              Exposure: Nominal 24h installed connector-hours · Historical Jan &amp; Jul 2025
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
