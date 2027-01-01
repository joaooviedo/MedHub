"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Database,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Stethoscope,
} from "lucide-react";
import { useMedHub } from "@/lib/medhub-store";
import type { SemesterCode } from "@/lib/types";

const NAV_ITEMS = [
  {
    id: "nav-painel",
    href: "/",
    label: "Painel",
    shortLabel: "Painel",
    icon: LayoutDashboard,
    match: (pathname: string) => pathname === "/",
  },
  {
    id: "nav-materias",
    href: "/materias",
    label: "Grade & Matérias",
    shortLabel: "Matérias",
    icon: BookOpen,
    match: (pathname: string) => pathname.startsWith("/materias"),
  },
  {
    id: "nav-calendario",
    href: "/calendario",
    label: "Calendário 2027",
    shortLabel: "Calendário",
    icon: CalendarDays,
    match: (pathname: string) => pathname.startsWith("/calendario"),
  },
];

const SEMESTER_OPTIONS: Array<{ code: SemesterCode; label: string; sub: string }> = [
  { code: "2027.1", label: "2027/1", sub: "5º Sem." },
  { code: "2027.2", label: "2027/2", sub: "6º Sem." },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    activeSemesterCode,
    setActiveSemesterCode,
    storageMode,
    userEmail,
    authError,
    signOut,
  } = useMedHub();
  const [signingOut, setSigningOut] = useState(false);

  // Na tela de login, renderiza de forma limpa sem barra de navegação
  if (pathname === "/login") {
    return <>{children}</>;
  }

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <Link
            id="brand-home-link"
            href="/"
            className="flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-white shadow-xs dark:text-slate-950"
            >
              <Stethoscope className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="flex flex-col">
              <span className="text-base font-semibold tracking-tight leading-none">
                MedHub
              </span>
              <span className="mt-1 hidden text-xs text-foreground-muted leading-none sm:inline">
                Medicina UFCSPA · 2027
              </span>
            </div>
          </Link>

          <nav
            aria-label="Navegação principal"
            className="hidden items-center gap-1 rounded-xl bg-surface-muted/80 p-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.match(pathname);
              return (
                <Link
                  key={item.id}
                  id={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-surface text-accent shadow-xs"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Selecionar semestre letivo"
              className="flex items-center rounded-xl border border-border bg-surface-muted/70 p-0.5"
            >
              {SEMESTER_OPTIONS.map((opt) => {
                const selected = activeSemesterCode === opt.code;
                return (
                  <button
                    key={opt.code}
                    id={`header-semester-${opt.code.replace(".", "-")}`}
                    type="button"
                    onClick={() => setActiveSemesterCode(opt.code)}
                    aria-pressed={selected}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all sm:px-3 ${
                      selected
                        ? "bg-accent text-white shadow-xs dark:text-slate-950"
                        : "text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`hidden text-[11px] font-normal lg:inline ${
                        selected
                          ? "text-white/85 dark:text-slate-950/80"
                          : "text-foreground-muted"
                      }`}
                    >
                      {opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              id="nav-signout-btn"
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              title={userEmail ? `Sair (${userEmail})` : "Sair"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-2.5 py-2 text-xs font-semibold text-foreground-muted transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 sm:px-3 dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {signingOut ? "Saindo…" : "Sair"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 pb-24 sm:px-6 sm:py-8 md:pb-10 lg:px-8">
        {authError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <span>{authError}</span>
          </div>
        )}
        {children}
      </main>

      <footer className="hidden border-t border-border/80 bg-surface/60 md:block">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4 text-xs text-foreground-muted lg:px-8">
          <p className="font-medium text-foreground">
            MedHub — Medicina UFCSPA · Ano Letivo 2027 (5º e 6º Semestres)
          </p>
          <div className="flex items-center gap-3">
            {userEmail && (
              <span className="font-mono text-[11px] text-foreground-muted">
                {userEmail}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-md bg-surface-muted px-2.5 py-1 font-medium text-foreground-muted">
              {storageMode === "supabase" ? (
                <>
                  <Database className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Supabase conectado
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Modo local (offline)
                </>
              )}
            </span>
          </div>
        </div>
      </footer>

      {/* Navegação inferior responsiva para celular e tablet retrato */}
      <nav
        aria-label="Navegação móvel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-3 px-2 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.match(pathname);
            return (
              <Link
                key={`${item.id}-mobile`}
                id={`${item.id}-mobile`}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-medium transition-colors ${
                  isActive
                    ? "bg-accent-soft text-accent"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
