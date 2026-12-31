import type { Metadata } from "next";
import { SubjectsView } from "@/components/SubjectsView";

export const metadata: Metadata = {
  title: "Grade & Matérias",
  description:
    "Grade horária semanal (Seg–Sex, Manhã e Tarde) e gestão de matrícula das disciplinas de 2027/1 e 2027/2 na UFCSPA.",
};

export default function MateriasPage() {
  return <SubjectsView />;
}
