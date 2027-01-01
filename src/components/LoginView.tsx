"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("invalid login credentials") ||
    lower.includes("invalid_credentials")
  ) {
    return "E-mail ou senha incorretos. Confira suas credenciais e tente novamente.";
  }
  if (lower.includes("email not confirmed")) {
    return "Seu e-mail ainda não foi confirmado no Supabase.";
  }
  if (lower.includes("too many requests") || lower.includes("rate limit")) {
    return "Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.";
  }
  if (lower.includes("network") || lower.includes("fetch")) {
    return "Falha de conexão com o servidor de autenticação. Verifique sua internet.";
  }
  return `Não foi possível entrar: ${message}`;
}

function getSafeRedirectPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  if (rawNext === "/login") {
    return "/";
  }
  return rawNext;
}

export function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeRedirectPath(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Preencha seu e-mail e sua senha para entrar.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage(
        "Supabase Auth não está configurado neste ambiente. Verifique NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        setErrorMessage(translateAuthError(error.message));
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch (err) {
      const fallback =
        err instanceof Error
          ? translateAuthError(err.message)
          : "Erro inesperado ao autenticar. Tente novamente.";
      setErrorMessage(fallback);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 sm:px-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white shadow-sm dark:text-slate-950"
          >
            <Stethoscope className="h-6 w-6" strokeWidth={2} />
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            MedHub
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Medicina UFCSPA · Ano Letivo 2027
          </p>
        </div>

        <section
          aria-labelledby="login-heading"
          className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
        >
          <div className="space-y-1">
            <h2
              id="login-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Entrar na sua conta
            </h2>
            <p className="text-xs text-foreground-muted">
              Acesso privado com sessão protegida via Supabase Auth.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-foreground"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-foreground-muted"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full rounded-xl border border-border bg-surface-muted/40 py-2.5 pr-3.5 pl-10 text-sm text-foreground placeholder:text-foreground-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-foreground"
              >
                Senha
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-foreground-muted"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-border bg-surface-muted/40 py-2.5 pr-11 pl-10 text-sm text-foreground placeholder:text-foreground-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-foreground-muted transition-colors hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              id="login-submit-btn"
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-950"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Entrando…
                </>
              ) : (
                "Entrar"
              )}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-2 border-t border-border/70 pt-4 text-[11px] text-foreground-muted">
            <ShieldCheck
              className="h-3.5 w-3.5 text-accent"
              aria-hidden="true"
            />
            <span>Acesso individual · Cadastro público desativado</span>
          </div>
        </section>
      </div>
    </div>
  );
}
