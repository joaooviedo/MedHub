-- MedHub — Seed Real 2027 (UFCSPA — Medicina 5º e 6º Semestres)
-- Execução idempotente com UUIDs determinísticos espelhados em src/lib/mock-data.ts

-- ============================================================================
-- 1. SEMESTRES 2027.1 e 2027.2
-- ============================================================================
INSERT INTO public.semesters (
  id, code, name, start_date, end_date, exam_start_date, exam_end_date, school_days_count, is_active
) VALUES
  (
    '10000000-0000-4000-8000-000000002027',
    '2027.1',
    '2027/1 — 5º Semestre',
    '2027-02-22',
    '2027-06-26',
    '2027-07-01',
    '2027-07-09',
    100,
    TRUE
  ),
  (
    '20000000-0000-4000-8000-000000002027',
    '2027.2',
    '2027/2 — 6º Semestre',
    '2027-08-02',
    '2027-12-13',
    '2027-12-14',
    '2027-12-20',
    104,
    FALSE
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  start_date = EXCLUDED.start_date,
  end_date = EXCLUDED.end_date,
  exam_start_date = EXCLUDED.exam_start_date,
  exam_end_date = EXCLUDED.exam_end_date,
  school_days_count = EXCLUDED.school_days_count,
  is_active = EXCLUDED.is_active;

-- ============================================================================
-- 2. DISCIPLINAS (13 disciplinas: 12 semestrais + 1 anual MED05002)
-- ============================================================================
INSERT INTO public.subjects (
  id, code, department, name, color, shift, periodicity, syllabus_status, notes
) VALUES
  -- 2027.1 (e anuais)
  (
    '30000000-0000-4000-8000-000000000001',
    'MED05008',
    'DCM',
    'Clínica Médica I',
    '#0f766e',
    'manha',
    'semestral',
    'pendente',
    'Rodízio clínico matutino diário (Seg–Sex 08:00–12:10).'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'MED05011',
    'DCM',
    'Oncologia e Cuidados Paliativos',
    '#be123c',
    'tarde',
    'semestral',
    'pendente',
    NULL
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'MED05006',
    'DSC',
    'Análise Crítica das Evidências',
    '#1d4ed8',
    'tarde',
    'semestral',
    'pendente',
    NULL
  ),
  (
    '30000000-0000-4000-8000-000000000004',
    'MED05007',
    'DCM',
    'Seminários Integradores de Clínica Médica',
    '#0369a1',
    'tarde',
    'semestral',
    'pendente',
    NULL
  ),
  (
    '30000000-0000-4000-8000-000000000005',
    'MED05002',
    'DFC',
    'Farmacologia Clínica I',
    '#b45309',
    'tarde',
    'anual',
    'pendente',
    'Disciplina anual com horários distintos em 2027/1 (Qui 14:10–15:50) e 2027/2 (Ter 14:10–15:50).'
  ),
  (
    '30000000-0000-4000-8000-000000000006',
    'MED05001',
    'DCM',
    'Diagnóstico Clínico por Imagem',
    '#0e7490',
    'tarde',
    'semestral',
    'pendente',
    NULL
  ),
  (
    '30000000-0000-4000-8000-000000000007',
    'MED05003',
    'DPML',
    'Patologia Clínica',
    '#4338ca',
    'tarde',
    'semestral',
    'pendente',
    'Turma TD (equivalente TB) nas sextas 14:10–17:30; na turma TA seria terça 14:10–17:30.'
  ),
  -- 2027.2
  (
    '30000000-0000-4000-8000-000000000008',
    'MED05009',
    'DCM',
    'Clínica Médica II',
    '#047857',
    'manha',
    'semestral',
    'pendente',
    'Rodízio clínico matutino diário (Seg–Sex 08:00–12:10).'
  ),
  (
    '30000000-0000-4000-8000-000000000009',
    'MED05010',
    'DCM',
    'Clínica Médica III',
    '#15803d',
    'manha',
    'semestral',
    'pendente',
    'Rodízio clínico matutino diário (Seg–Sex 08:00–12:10).'
  ),
  (
    '30000000-0000-4000-8000-000000000010',
    'XMED05001',
    'DSC',
    'Medicina de Família e Comunidade I',
    '#0d9488',
    'tarde',
    'semestral',
    'pendente',
    NULL
  ),
  (
    '30000000-0000-4000-8000-000000000011',
    'MED05005',
    'DCM',
    'Ética Médica',
    '#475569',
    'tarde',
    'semestral',
    'pendente',
    NULL
  ),
  (
    '30000000-0000-4000-8000-000000000012',
    'XMED05002',
    'DCM',
    'Geriatria',
    '#c2410c',
    'tarde',
    'semestral',
    'pendente',
    NULL
  ),
  (
    '30000000-0000-4000-8000-000000000013',
    'MED05004',
    'DCLC',
    'Técnica Operatória',
    '#dc2626',
    'tarde',
    'semestral',
    'pendente',
    NULL
  )
ON CONFLICT (id) DO UPDATE SET
  code = EXCLUDED.code,
  department = EXCLUDED.department,
  name = EXCLUDED.name,
  color = EXCLUDED.color,
  shift = EXCLUDED.shift,
  periodicity = EXCLUDED.periodicity,
  syllabus_status = EXCLUDED.syllabus_status,
  notes = EXCLUDED.notes;

-- ============================================================================
-- 3. VÍNCULOS DISCIPLINA <-> SEMESTRE (14 registros: 7 em 2027.1 + 7 em 2027.2)
-- ============================================================================
INSERT INTO public.subject_semesters (
  id, subject_id, semester_id, class_group, enrollment_status, weekly_schedule_json
) VALUES
  -- 2027.1
  (
    '40000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000002027',
    'TABCDE',
    'confirmada',
    '[{"day":1,"start":"08:00","end":"12:10"},{"day":2,"start":"08:00","end":"12:10"},{"day":3,"start":"08:00","end":"12:10"},{"day":4,"start":"08:00","end":"12:10"},{"day":5,"start":"08:00","end":"12:10"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":1,"start":"13:20","end":"15:50"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":1,"start":"15:50","end":"17:30"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":3,"start":"13:20","end":"15:00"}]'::jsonb
  ),
  -- MED05002 (Anual) — vínculo 2027.1 (Qui 14:10–15:50)
  (
    '40000000-0000-4000-8000-000000000005',
    '30000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'confirmada',
    '[{"day":4,"start":"14:10","end":"15:50"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000006',
    '30000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":4,"start":"15:50","end":"18:20"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000007',
    '30000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000002027',
    'TD (eq. TB)',
    'prevista',
    '[{"day":5,"start":"14:10","end":"17:30"}]'::jsonb
  ),
  -- 2027.2
  (
    '40000000-0000-4000-8000-000000000008',
    '30000000-0000-4000-8000-000000000008',
    '20000000-0000-4000-8000-000000002027',
    'TABCDE',
    'confirmada',
    '[{"day":1,"start":"08:00","end":"12:10"},{"day":2,"start":"08:00","end":"12:10"},{"day":3,"start":"08:00","end":"12:10"},{"day":4,"start":"08:00","end":"12:10"},{"day":5,"start":"08:00","end":"12:10"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000009',
    '30000000-0000-4000-8000-000000000009',
    '20000000-0000-4000-8000-000000002027',
    'TABCDE',
    'confirmada',
    '[{"day":1,"start":"08:00","end":"12:10"},{"day":2,"start":"08:00","end":"12:10"},{"day":3,"start":"08:00","end":"12:10"},{"day":4,"start":"08:00","end":"12:10"},{"day":5,"start":"08:00","end":"12:10"}]'::jsonb
  ),
  -- MED05002 (Anual) — vínculo 2027.2 (Ter 14:10–15:50)
  (
    '40000000-0000-4000-8000-000000000014',
    '30000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'confirmada',
    '[{"day":2,"start":"14:10","end":"15:50"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000010',
    '30000000-0000-4000-8000-000000000010',
    '20000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":1,"start":"14:10","end":"16:40"},{"day":3,"start":"14:10","end":"16:40"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000011',
    '30000000-0000-4000-8000-000000000011',
    '20000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":2,"start":"15:50","end":"17:30"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000012',
    '30000000-0000-4000-8000-000000000012',
    '20000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":2,"start":"17:30","end":"20:30"}]'::jsonb
  ),
  (
    '40000000-0000-4000-8000-000000000013',
    '30000000-0000-4000-8000-000000000013',
    '20000000-0000-4000-8000-000000002027',
    'TAB (prev. TD)',
    'prevista',
    '[{"day":5,"start":"13:20","end":"15:00"}]'::jsonb
  )
ON CONFLICT (id) DO UPDATE SET
  semester_id = EXCLUDED.semester_id,
  class_group = EXCLUDED.class_group,
  enrollment_status = EXCLUDED.enrollment_status,
  weekly_schedule_json = EXCLUDED.weekly_schedule_json;

-- ============================================================================
-- 4. EVENTOS DO CALENDÁRIO INSTITUCIONAL UFCSPA 2027 (46 eventos)
-- ============================================================================
INSERT INTO public.calendar_events (
  id, semester_id, title, description, event_type, start_date, end_date, all_day
) VALUES
  -- 2027.1 (28 eventos)
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000002027', 'Renovação de Matrícula 2027/1 (1ª a 3ª Fase e Ajuste)', 'Período oficial de matrícula e ajuste de grade do 1º semestre de 2027 na UFCSPA.', 'matricula', '2027-01-11', '2027-01-27', TRUE),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000002027', 'Feriado: Navegantes', 'Feriado municipal em Porto Alegre — Nossa Senhora dos Navegantes.', 'feriado', '2027-02-02', '2027-02-02', TRUE),
  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000002027', 'Feriado: Carnaval (até 14h de 10/02)', 'Ponto facultativo / recesso de Carnaval até 14h de quarta-feira de cinzas (10/02).', 'feriado', '2027-02-08', '2027-02-10', TRUE),
  ('50000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000002027', 'Início do 1º Período Letivo 2027', 'Abertura oficial das aulas do 5º semestre (2027/1).', 'marco', '2027-02-22', '2027-02-22', TRUE),
  ('50000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000002027', 'Solicitação de Matrícula Extraordinária 2027/1 (SEI)', 'Prazo para solicitação de matrícula extraordinária via processo no SEI.', 'matricula', '2027-02-22', '2027-03-19', TRUE),
  ('50000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000002027', 'Cancelamento/Trancamento de Disciplinas 2027/1 (SEI)', 'Prazo para cancelamento ou trancamento de disciplinas via SEI.', 'matricula', '2027-03-02', '2027-03-29', TRUE),
  ('50000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000002027', 'Divulgação do Cronograma de Atividades Complementares', 'Publicação do calendário institucional de atividades complementares.', 'evento', '2027-03-17', '2027-03-17', TRUE),
  ('50000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000002027', 'Feira das Ligas Acadêmicas (dia letivo)', 'Apresentação das ligas acadêmicas da UFCSPA — mantém-se dia letivo.', 'evento', '2027-03-23', '2027-03-23', TRUE),
  ('50000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000002027', 'Feriado: Paixão de Cristo', 'Feriado nacional — Sexta-feira Santa.', 'feriado', '2027-03-26', '2027-03-26', TRUE),
  ('50000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000002027', 'Dia Não Letivo', 'Sábado seguinte à Paixão de Cristo sem atividades letivas.', 'nao_letivo', '2027-03-27', '2027-03-27', TRUE),
  ('50000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000002027', 'Feriado: Tiradentes', 'Feriado nacional de Tiradentes.', 'feriado', '2027-04-21', '2027-04-21', TRUE),
  ('50000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000002027', 'Divulgação de Edital de Monitoria 2027/2', 'Publicação do edital de seleção de monitores para o segundo semestre de 2027.', 'evento', '2027-04-22', '2027-04-22', TRUE),
  ('50000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000002027', 'Feriado: Dia do Trabalho', 'Feriado nacional — Dia Internacional dos Trabalhadores.', 'feriado', '2027-05-01', '2027-05-01', TRUE),
  ('50000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000002027', 'UFCSPA Acolhe', 'Evento institucional de integração e acolhimento da comunidade acadêmica.', 'evento', '2027-05-22', '2027-05-22', TRUE),
  ('50000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000002027', 'Feriado: Corpus Christi', 'Feriado de Corpus Christi.', 'feriado', '2027-05-27', '2027-05-27', TRUE),
  ('50000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000002027', 'Dias Não Letivos', 'Sexta e sábado subsequentes ao feriado de Corpus Christi.', 'nao_letivo', '2027-05-28', '2027-05-29', TRUE),
  ('50000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000002027', 'Dia Não Letivo: Jogo da Seleção Brasileira (Copa Feminina)', 'Suspensão das atividades letivas em razão de jogo da Seleção Brasileira na Copa do Mundo Feminina.', 'nao_letivo', '2027-06-24', '2027-06-24', TRUE),
  ('50000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000002027', 'Término do 1º Período Letivo 2027 (letivo só pela manhã — jogo em POA)', 'Último dia letivo de 2027/1 com expediente apenas no turno da manhã devido a jogo em Porto Alegre.', 'marco', '2027-06-26', '2027-06-26', TRUE),
  ('50000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000002027', 'Exames Finais — Disciplinas de Quinta-feira', 'Aplicação dos exames finais das disciplinas ministradas às quintas-feiras.', 'exame', '2027-07-01', '2027-07-01', TRUE),
  ('50000000-0000-4000-8000-000000000020', '10000000-0000-4000-8000-000000002027', 'Exames Finais — Disciplinas de Sexta-feira', 'Aplicação dos exames finais das disciplinas ministradas às sextas-feiras.', 'exame', '2027-07-02', '2027-07-02', TRUE),
  ('50000000-0000-4000-8000-000000000021', '10000000-0000-4000-8000-000000002027', 'Exames Finais — Disciplinas de Sábado (manhã)', 'Aplicação dos exames finais das disciplinas de sábado pela manhã.', 'exame', '2027-07-03', '2027-07-03', TRUE),
  ('50000000-0000-4000-8000-000000000022', '10000000-0000-4000-8000-000000002027', 'Sem Exames — Jogo da Copa em Porto Alegre', 'Interrupção do calendário de exames devido a partida da Copa em Porto Alegre.', 'nao_letivo', '2027-07-05', '2027-07-05', TRUE),
  ('50000000-0000-4000-8000-000000000023', '10000000-0000-4000-8000-000000002027', 'Exames Finais — Disciplinas de Terça-feira', 'Aplicação dos exames finais das disciplinas ministradas às terças-feiras.', 'exame', '2027-07-06', '2027-07-06', TRUE),
  ('50000000-0000-4000-8000-000000000024', '10000000-0000-4000-8000-000000002027', 'Exames Finais — Disciplinas de Quarta-feira', 'Aplicação dos exames finais das disciplinas ministradas às quartas-feiras.', 'exame', '2027-07-07', '2027-07-07', TRUE),
  ('50000000-0000-4000-8000-000000000025', '10000000-0000-4000-8000-000000002027', 'Sem Exames — Jogo da Copa em Porto Alegre', 'Interrupção do calendário de exames devido a partida da Copa em Porto Alegre.', 'nao_letivo', '2027-07-08', '2027-07-08', TRUE),
  ('50000000-0000-4000-8000-000000000026', '10000000-0000-4000-8000-000000002027', 'Exames Finais — Disciplinas de Segunda-feira', 'Aplicação dos exames finais das disciplinas ministradas às segundas-feiras.', 'exame', '2027-07-09', '2027-07-09', TRUE),
  ('50000000-0000-4000-8000-000000000027', '10000000-0000-4000-8000-000000002027', 'Recesso Acadêmico', 'Recesso entre o 1º e o 2º período letivo de 2027.', 'recesso', '2027-07-10', '2027-08-01', TRUE),
  ('50000000-0000-4000-8000-000000000028', '10000000-0000-4000-8000-000000002027', 'Data final para fechamento de notas 2027/1', 'Prazo limite docente para lançamento e consolidação de conceitos de 2027/1.', 'marco', '2027-07-13', '2027-07-13', TRUE),

  -- 2027.2 (18 eventos)
  ('50000000-0000-4000-8000-000000000029', '20000000-0000-4000-8000-000000002027', 'Renovação de Matrícula 2027/2 (1ª a 3ª Fase e Ajuste)', 'Período oficial de matrícula e ajuste de grade do 2º semestre de 2027.', 'matricula', '2027-07-15', '2027-07-29', TRUE),
  ('50000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000002027', 'Início do 2º Período Letivo 2027', 'Abertura oficial das aulas do 6º semestre (2027/2).', 'marco', '2027-08-02', '2027-08-02', TRUE),
  ('50000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000002027', 'Trancamento/Cancelamento/Matrícula Extraordinária 2027/2 (SEI)', 'Prazo unificado de alterações de matrícula via SEI para 2027/2.', 'matricula', '2027-08-02', '2027-08-26', TRUE),
  ('50000000-0000-4000-8000-000000000032', '20000000-0000-4000-8000-000000002027', 'Dia Não Letivo', 'Segunda-feira anterior ao feriado de 7 de setembro.', 'nao_letivo', '2027-09-06', '2027-09-06', TRUE),
  ('50000000-0000-4000-8000-000000000033', '20000000-0000-4000-8000-000000002027', 'Feriado: Independência da República', 'Feriado nacional — 7 de Setembro.', 'feriado', '2027-09-07', '2027-09-07', TRUE),
  ('50000000-0000-4000-8000-000000000034', '20000000-0000-4000-8000-000000002027', 'Feriado: Revolução Farroupilha', 'Feriado estadual no Rio Grande do Sul — Dia do Gaúcho.', 'feriado', '2027-09-20', '2027-09-20', TRUE),
  ('50000000-0000-4000-8000-000000000035', '20000000-0000-4000-8000-000000002027', 'Dia Não Letivo', 'Segunda-feira anterior ao feriado de 12 de outubro.', 'nao_letivo', '2027-10-11', '2027-10-11', TRUE),
  ('50000000-0000-4000-8000-000000000036', '20000000-0000-4000-8000-000000002027', 'Feriado: Nossa Senhora Aparecida', 'Feriado nacional — Padroeira do Brasil.', 'feriado', '2027-10-12', '2027-10-12', TRUE),
  ('50000000-0000-4000-8000-000000000037', '20000000-0000-4000-8000-000000002027', 'XIII Mostra de Ensino, Pesquisa e Extensão', 'Evento científico anual da UFCSPA.', 'evento', '2027-10-20', '2027-10-22', TRUE),
  ('50000000-0000-4000-8000-000000000038', '20000000-0000-4000-8000-000000002027', 'Feriado: Dia do Servidor Público', 'Feriado / ponto facultativo do Dia do Servidor Público.', 'feriado', '2027-10-29', '2027-10-29', TRUE),
  ('50000000-0000-4000-8000-000000000039', '20000000-0000-4000-8000-000000002027', 'Dia Não Letivo', 'Sábado subsequente ao Dia do Servidor Público.', 'nao_letivo', '2027-10-30', '2027-10-30', TRUE),
  ('50000000-0000-4000-8000-000000000040', '20000000-0000-4000-8000-000000002027', 'Dia Não Letivo', 'Segunda-feira anterior ao feriado de Finados.', 'nao_letivo', '2027-11-01', '2027-11-01', TRUE),
  ('50000000-0000-4000-8000-000000000041', '20000000-0000-4000-8000-000000002027', 'Feriado: Finados', 'Feriado nacional de Finados.', 'feriado', '2027-11-02', '2027-11-02', TRUE),
  ('50000000-0000-4000-8000-000000000042', '20000000-0000-4000-8000-000000002027', 'Feriado: Proclamação da República', 'Feriado nacional — 15 de Novembro.', 'feriado', '2027-11-15', '2027-11-15', TRUE),
  ('50000000-0000-4000-8000-000000000043', '20000000-0000-4000-8000-000000002027', 'Feriado: Dia da Consciência Negra', 'Feriado nacional — Dia de Zumbi e da Consciência Negra.', 'feriado', '2027-11-20', '2027-11-20', TRUE),
  ('50000000-0000-4000-8000-000000000044', '20000000-0000-4000-8000-000000002027', 'Término do 2º Período Letivo 2027', 'Último dia letivo do 6º semestre (2027/2).', 'marco', '2027-12-13', '2027-12-13', TRUE),
  ('50000000-0000-4000-8000-000000000045', '20000000-0000-4000-8000-000000002027', 'Período de Exames Finais 2027/2', 'Semana de aplicação dos exames finais do 2º semestre de 2027.', 'exame', '2027-12-14', '2027-12-20', TRUE),
  ('50000000-0000-4000-8000-000000000046', '20000000-0000-4000-8000-000000002027', 'Data final para fechamento de notas 2027/2', 'Prazo limite docente para lançamento e consolidação de conceitos de 2027/2.', 'marco', '2027-12-21', '2027-12-21', TRUE)
ON CONFLICT (id) DO UPDATE SET
  semester_id = EXCLUDED.semester_id,
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  event_type = EXCLUDED.event_type,
  start_date = EXCLUDED.start_date,
  end_date = EXCLUDED.end_date,
  all_day = EXCLUDED.all_day;
