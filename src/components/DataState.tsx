"use client";

import { AlertCircle, HelpCircle } from "lucide-react";

export function LoadingPanel({ label = "Loading dataset..." }: { label?: string }) {
  return (
    <div className="rounded border border-slate-800 bg-[#0F1624] p-6">
      <div className="flex items-center gap-3 text-xs text-slate-300 font-mono">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-700 border-t-teal-400" />
        <span>{label}</span>
      </div>
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="h-20 rounded bg-slate-800/50 animate-pulse" />
        <div className="h-20 rounded bg-slate-800/50 animate-pulse" />
        <div className="h-20 rounded bg-slate-800/50 animate-pulse" />
        <div className="h-20 rounded bg-slate-800/50 animate-pulse" />
      </div>
    </div>
  );
}

export function ErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded border border-rose-500/40 bg-rose-950/30 p-5">
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-rose-200">Unable to load analytics data</h3>
          <p className="text-xs text-rose-300">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded border border-rose-500/40 bg-rose-900/40 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-900/70"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function InfoTooltip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex items-center ml-1.5 align-middle">
      <HelpCircle className="h-3.5 w-3.5 text-slate-500 hover:text-teal-400 cursor-help transition-colors" />
      <span className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded border border-slate-700 bg-[#0B101B] px-3 py-2 text-[11px] leading-relaxed font-normal text-slate-200 opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
        {text}
      </span>
    </span>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-800 pb-4">
      <div>
        <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-100">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-xs sm:text-sm text-slate-400">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}
