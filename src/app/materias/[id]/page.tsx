import type { Metadata } from "next";
import { Suspense } from "react";
import { SubjectDetailView } from "@/components/SubjectDetailView";
import { MOCK_SUBJECTS } from "@/lib/mock-data";

export const metadata: Metadata = {
  title: "Disciplina",
  description:
    "Aulas, temas do plano de ensino e revisões espaçadas FSRS da disciplina.",
};

export async function generateStaticParams() {
  return MOCK_SUBJECTS.map((subject) => ({
    id: subject.id,
  }));
}

async function SubjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SubjectDetailView subjectId={id} />;
}

export default function SubjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-surface p-8 text-sm text-foreground-muted">
          Carregando disciplina…
        </div>
      }
    >
      <SubjectDetailContent params={params} />
    </Suspense>
  );
}
