-- MedHub — Schema Inicial (Fase 1)
-- Medicina UFCSPA — Ano Letivo 2027 (5º e 6º Semestres)
-- Suporta disciplinas semestrais e anuais (via subject_semesters) mantendo
-- syllabus_topics, classes, notion_notes e review_items unificados em subject_id.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Trigger auxiliar para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. SEMESTRES LETIVOS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code IN ('2027.1', '2027.2')),
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  exam_start_date DATE NOT NULL,
  exam_end_date DATE NOT NULL,
  school_days_count INTEGER NOT NULL CHECK (school_days_count >= 0),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date),
  CHECK (exam_end_date >= exam_start_date)
);

CREATE INDEX IF NOT EXISTS idx_semesters_is_active ON public.semesters (is_active);

DROP TRIGGER IF EXISTS trg_semesters_updated_at ON public.semesters;
CREATE TRIGGER trg_semesters_updated_at
  BEFORE UPDATE ON public.semesters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 2. DISCIPLINAS (ENTIDADE ÚNICA PARA SEMESTRAIS E ANUAIS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('manha', 'tarde')),
  periodicity TEXT NOT NULL DEFAULT 'semestral' CHECK (periodicity IN ('semestral', 'anual')),
  syllabus_status TEXT NOT NULL DEFAULT 'pendente' CHECK (syllabus_status IN ('pendente', 'importada')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subjects_department ON public.subjects (department);
CREATE INDEX IF NOT EXISTS idx_subjects_shift ON public.subjects (shift);
CREATE INDEX IF NOT EXISTS idx_subjects_periodicity ON public.subjects (periodicity);

DROP TRIGGER IF EXISTS trg_subjects_updated_at ON public.subjects;
CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. VÍNCULO DISCIPLINA <-> SEMESTRE (PERMITE HORÁRIOS DISTINTOS EM MATÉRIAS ANUAIS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subject_semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  class_group TEXT NOT NULL,
  enrollment_status TEXT NOT NULL DEFAULT 'prevista'
    CHECK (enrollment_status IN ('confirmada', 'prevista', 'a_definir')),
  weekly_schedule_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (subject_id, semester_id)
);

CREATE INDEX IF NOT EXISTS idx_subject_semesters_semester_id
  ON public.subject_semesters (semester_id);
CREATE INDEX IF NOT EXISTS idx_subject_semesters_subject_id
  ON public.subject_semesters (subject_id);
CREATE INDEX IF NOT EXISTS idx_subject_semesters_enrollment_status
  ON public.subject_semesters (enrollment_status);

DROP TRIGGER IF EXISTS trg_subject_semesters_updated_at ON public.subject_semesters;
CREATE TRIGGER trg_subject_semesters_updated_at
  BEFORE UPDATE ON public.subject_semesters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. EVENTOS DO CALENDÁRIO ACADÊMICO
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'marco',
      'feriado',
      'nao_letivo',
      'recesso',
      'matricula',
      'exame',
      'prova',
      'evento'
    )
  ),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  all_day BOOLEAN NOT NULL DEFAULT TRUE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  google_event_id TEXT,
  google_calendar_id TEXT,
  last_calendar_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_semester_id
  ON public.calendar_events (semester_id);
CREATE INDEX IF NOT EXISTS idx_calendar_events_start_date
  ON public.calendar_events (start_date);
CREATE INDEX IF NOT EXISTS idx_calendar_events_event_type
  ON public.calendar_events (event_type);
CREATE INDEX IF NOT EXISTS idx_calendar_events_subject_id
  ON public.calendar_events (subject_id) WHERE subject_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_calendar_events_google_event_id
  ON public.calendar_events (google_event_id) WHERE google_event_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_calendar_events_updated_at ON public.calendar_events;
CREATE TRIGGER trg_calendar_events_updated_at
  BEFORE UPDATE ON public.calendar_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. TEMAS DO PLANO DE ENSINO (SYLLABUS TOPICS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.syllabus_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.syllabus_topics(id) ON DELETE CASCADE,
  code TEXT,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  mastery_status TEXT NOT NULL DEFAULT 'nao_iniciado'
    CHECK (mastery_status IN ('nao_iniciado', 'em_estudo', 'revisao', 'dominado')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_syllabus_topics_subject_id
  ON public.syllabus_topics (subject_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_syllabus_topics_parent_id
  ON public.syllabus_topics (parent_id) WHERE parent_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_syllabus_topics_updated_at ON public.syllabus_topics;
CREATE TRIGGER trg_syllabus_topics_updated_at
  BEFORE UPDATE ON public.syllabus_topics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 6. AULAS (LIGADAS DIRETAMENTE AO SUBJECT_ID ÚNICO)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 100 CHECK (duration_minutes > 0),
  class_type TEXT NOT NULL DEFAULT 'teorica'
    CHECK (class_type IN ('teorica', 'pratica', 'ambulatorio', 'seminario')),
  status TEXT NOT NULL DEFAULT 'planejada'
    CHECK (status IN ('planejada', 'assistida', 'resumida')),
  google_event_id TEXT,
  last_calendar_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_classes_subject_id
  ON public.classes (subject_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_classes_status
  ON public.classes (status);

DROP TRIGGER IF EXISTS trg_classes_updated_at ON public.classes;
CREATE TRIGGER trg_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 7. RELAÇÃO N:N ENTRE AULAS E TEMAS DO PLANO DE ENSINO
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.class_topics (
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  syllabus_topic_id UUID NOT NULL REFERENCES public.syllabus_topics(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (class_id, syllabus_topic_id)
);

CREATE INDEX IF NOT EXISTS idx_class_topics_syllabus_topic_id
  ON public.class_topics (syllabus_topic_id);

-- ============================================================================
-- 8. NOTAS SINCRONIZADAS DO NOTION
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notion_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  notion_page_id TEXT NOT NULL UNIQUE,
  notion_url TEXT NOT NULL,
  markdown_content TEXT NOT NULL DEFAULT '',
  content_hash TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notion_notes_subject_id
  ON public.notion_notes (subject_id);
CREATE INDEX IF NOT EXISTS idx_notion_notes_class_id
  ON public.notion_notes (class_id) WHERE class_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_notion_notes_updated_at ON public.notion_notes;
CREATE TRIGGER trg_notion_notes_updated_at
  BEFORE UPDATE ON public.notion_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 9. ITENS DE REVISÃO ESPAÇADA (FSRS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.review_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  syllabus_topic_id UUID REFERENCES public.syllabus_topics(id) ON DELETE SET NULL,
  notion_note_id UUID REFERENCES public.notion_notes(id) ON DELETE SET NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('conceito', 'flashcard', 'erro')),
  prompt TEXT,
  answer TEXT,
  fsrs_state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  due_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  exam_deadline DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_review_items_subject_id
  ON public.review_items (subject_id);
CREATE INDEX IF NOT EXISTS idx_review_items_due_date
  ON public.review_items (due_date);
CREATE INDEX IF NOT EXISTS idx_review_items_syllabus_topic_id
  ON public.review_items (syllabus_topic_id) WHERE syllabus_topic_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_review_items_updated_at ON public.review_items;
CREATE TRIGGER trg_review_items_updated_at
  BEFORE UPDATE ON public.review_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 10. GRAFO DE CONHECIMENTO (BASE PARA LEARNING HARNESS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.knowledge_graph_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  syllabus_topic_id UUID REFERENCES public.syllabus_topics(id) ON DELETE SET NULL,
  node_type TEXT NOT NULL DEFAULT 'conceito'
    CHECK (node_type IN ('conceito', 'doenca', 'sintoma', 'farmaco', 'exame', 'procedimento', 'guideline')),
  label TEXT NOT NULL,
  summary TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kg_nodes_subject_id
  ON public.knowledge_graph_nodes (subject_id) WHERE subject_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_kg_nodes_node_type
  ON public.knowledge_graph_nodes (node_type);

DROP TRIGGER IF EXISTS trg_kg_nodes_updated_at ON public.knowledge_graph_nodes;
CREATE TRIGGER trg_kg_nodes_updated_at
  BEFORE UPDATE ON public.knowledge_graph_nodes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.knowledge_graph_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_node_id UUID NOT NULL REFERENCES public.knowledge_graph_nodes(id) ON DELETE CASCADE,
  target_node_id UUID NOT NULL REFERENCES public.knowledge_graph_nodes(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL
    CHECK (relation_type IN ('pre_requisito', 'causa', 'trata', 'diagnostica', 'correlaciona', 'contraindica', 'parte_de')),
  weight NUMERIC(4, 3) NOT NULL DEFAULT 1.000,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_node_id, target_node_id, relation_type),
  CHECK (source_node_id <> target_node_id)
);

CREATE INDEX IF NOT EXISTS idx_kg_edges_source_node_id
  ON public.knowledge_graph_edges (source_node_id);
CREATE INDEX IF NOT EXISTS idx_kg_edges_target_node_id
  ON public.knowledge_graph_edges (target_node_id);

DROP TRIGGER IF EXISTS trg_kg_edges_updated_at ON public.knowledge_graph_edges;
CREATE TRIGGER trg_kg_edges_updated_at
  BEFORE UPDATE ON public.knowledge_graph_edges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
