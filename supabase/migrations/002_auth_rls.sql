-- MedHub — Blindagem de Produção: Supabase Auth (Usuário Único) + RLS
-- Revoga todos os privilégios da role `anon`, concede acesso à role `authenticated`
-- e ativa Row Level Security com política `authenticated_full_access` em todas
-- as tabelas do schema `public`.

-- 1. Revoga privilégios da role anônima (`anon`)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE USAGE ON SCHEMA public FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon;

-- 2. Concede privilégios de leitura e escrita à role `authenticated`
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- 3. Ativa RLS e aplica política `authenticated_full_access` em todas as tabelas de `public`
DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t.tablename);
    EXECUTE format(
      'DROP POLICY IF EXISTS authenticated_full_access ON public.%I;',
      t.tablename
    );
    EXECUTE format(
      'CREATE POLICY authenticated_full_access ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true);',
      t.tablename
    );
  END LOOP;
END $$;
