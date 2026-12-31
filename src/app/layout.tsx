import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { MedHubProvider } from "@/lib/medhub-store";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MedHub — Medicina UFCSPA 2027",
    template: "%s · MedHub UFCSPA",
  },
  description:
    "Plataforma pessoal de estudos e organização acadêmica para Medicina UFCSPA — Ano Letivo 2027 (5º e 6º semestres).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans selection:bg-accent-soft selection:text-accent-strong">
        <MedHubProvider>
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-background text-sm text-foreground-muted">
                Carregando MedHub…
              </div>
            }
          >
            <AppShell>{children}</AppShell>
          </Suspense>
        </MedHubProvider>
      </body>
    </html>
  );
}
