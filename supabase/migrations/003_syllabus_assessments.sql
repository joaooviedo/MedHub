-- MedHub — Fase 2A: Suporte a Importação de Planos de Ensino, Provas, Trabalhos e Seminários
-- Adiciona `source` e `assessment_weight` em `calendar_events` e amplia `event_type`
-- para incluir `'trabalho'` e `'seminario'`.

-- 1. Novas colunas em `calendar_events`
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'institucional',
  ADD COLUMN IF NOT EXISTS assessment_weight TEXT;

-- Garante constraint CHECK para `source` de forma idempotente
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.calendar_events'::regclass
      AND conname = 'calendar_events_source_check'
  ) THEN
    ALTER TABLE public.calendar_events
      ADD CONSTRAINT calendar_events_source_check
      CHECK (source IN ('institucional', 'plano_de_ensino', 'manual'));
  END IF;
END $$;

-- 2. Amplia o CHECK de `event_type` para incluir 'trabalho' e 'seminario'
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.calendar_events'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%event_type%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.calendar_events DROP CONSTRAINT %I;',
      c.conname
    );
  END LOOP;

  ALTER TABLE public.calendar_events
    ADD CONSTRAINT calendar_events_event_type_check
    CHECK (
      event_type IN (
        'marco',
        'feriado',
        'nao_letivo',
        'recesso',
        'matricula',
        'exame',
        'prova',
        'trabalho',
        'seminario',
        'evento'
      )
    );
END $$;

-- 3. Índice para consultas por origem (institucional vs. plano_de_ensino vs. manual)
CREATE INDEX IF NOT EXISTS idx_calendar_events_source
  ON public.calendar_events (source);
