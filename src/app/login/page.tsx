import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginView } from "@/components/LoginView";

export const metadata: Metadata = {
  title: "Entrar",
  description:
    "Acesso autenticado ao MedHub — Medicina UFCSPA 2027 (5º e 6º semestres).",
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-sm text-foreground-muted">
          Carregando tela de acesso…
        </div>
      }
    >
      <LoginView />
    </Suspense>
  );
}
