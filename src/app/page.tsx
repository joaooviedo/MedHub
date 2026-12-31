import type { Metadata } from "next";
import { DashboardView } from "@/components/DashboardView";

export const metadata: Metadata = {
  title: "Painel — Medicina UFCSPA 2027",
  description:
    "Painel de controle do ano letivo 2027 (5º e 6º semestres de Medicina UFCSPA) com contagem regressiva, resumo de matrícula e próximos eventos.",
};

export default function HomePage() {
  return <DashboardView />;
}
