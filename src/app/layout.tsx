import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MedHub — Medicina 2027.1 (5º Semestre)",
  description:
    "Central pessoal de estudos para Medicina (5º semestre 2027.1) com repetição espaçada FSRS, Supabase, Notion e Google Agenda.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans selection:bg-accent-soft selection:text-accent-strong">
        {children}
      </body>
    </html>
  );
}
