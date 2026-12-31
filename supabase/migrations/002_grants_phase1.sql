-- MedHub — Permissões iniciais (Fase 1 — uso pessoal sem login obrigatório)
-- Libera leitura e escrita via PostgREST (anon / authenticated) nas tabelas do MedHub.
-- Na Fase 2 (ao ativar Supabase Auth), substitua por políticas RLS por auth.uid().

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.semesters,
  public.subjects,
  public.subject_semesters,
  public.calendar_events,
  public.syllabus_topics,
  public.classes,
  public.class_topics,
  public.notion_notes,
  public.review_items,
  public.knowledge_graph_nodes,
  public.knowledge_graph_edges
TO anon, authenticated;
