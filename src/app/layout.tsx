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
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)] font-sans selection:bg-teal-900/15 selection:text-teal-950">
        {children}
      </body>
    </html>
  );
}
