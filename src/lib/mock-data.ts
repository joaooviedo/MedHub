import type {
  CalendarEvent,
  CalendarEventType,
  ClassStatus,
  ClassType,
  EnrollmentStatus,
  MedHubDataSnapshot,
  Semester,
  SemesterCode,
  Subject,
  SubjectSemester,
  WeeklyScheduleSlot,
} from "./types";

export const SEMESTER_IDS = {
  "2027.1": "10000000-0000-4000-8000-000000002027",
  "2027.2": "20000000-0000-4000-8000-000000002027",
} as const;

export const MOCK_SEMESTERS: Semester[] = [
  {
    id: SEMESTER_IDS["2027.1"],
    code: "2027.1",
    name: "2027/1 — 5º Semestre",
    start_date: "2027-02-22",
    end_date: "2027-06-26",
    exam_start_date: "2027-07-01",
    exam_end_date: "2027-07-09",
    school_days_count: 100,
    is_active: true,
  },
  {
    id: SEMESTER_IDS["2027.2"],
    code: "2027.2",
    name: "2027/2 — 6º Semestre",
    start_date: "2027-08-02",
    end_date: "2027-12-13",
    exam_start_date: "2027-12-14",
    exam_end_date: "2027-12-20",
    school_days_count: 104,
    is_active: false,
  },
];

const MORNING_WEEKDAYS: WeeklyScheduleSlot[] = [
  { day: 1, start: "08:00", end: "12:10" },
  { day: 2, start: "08:00", end: "12:10" },
  { day: 3, start: "08:00", end: "12:10" },
  { day: 4, start: "08:00", end: "12:10" },
  { day: 5, start: "08:00", end: "12:10" },
];

export const MOCK_SUBJECTS: Subject[] = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    code: "MED05008",
    department: "DCM",
    name: "Clínica Médica I",
    color: "#0f766e",
    shift: "manha",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: "Rodízio clínico matutino diário (Seg–Sex 08:00–12:10).",
  },
  {
    id: "30000000-0000-4000-8000-000000000002",
    code: "MED05011",
    department: "DCM",
    name: "Oncologia e Cuidados Paliativos",
    color: "#be123c",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
  {
    id: "30000000-0000-4000-8000-000000000003",
    code: "MED05006",
    department: "DSC",
    name: "Análise Crítica das Evidências",
    color: "#1d4ed8",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
  {
    id: "30000000-0000-4000-8000-000000000004",
    code: "MED05007",
    department: "DCM",
    name: "Seminários Integradores de Clínica Médica",
    color: "#0369a1",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
  {
    id: "30000000-0000-4000-8000-000000000005",
    code: "MED05002",
    department: "DFC",
    name: "Farmacologia Clínica I",
    color: "#b45309",
    shift: "tarde",
    periodicity: "anual",
    syllabus_status: "pendente",
    notes:
      "Disciplina anual com horários distintos em 2027/1 (Qui 14:10–15:50) e 2027/2 (Ter 14:10–15:50).",
  },
  {
    id: "30000000-0000-4000-8000-000000000006",
    code: "MED05001",
    department: "DCM",
    name: "Diagnóstico Clínico por Imagem",
    color: "#0e7490",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
  {
    id: "30000000-0000-4000-8000-000000000007",
    code: "MED05003",
    department: "DPML",
    name: "Patologia Clínica",
    color: "#4338ca",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes:
      "Turma TD (equivalente TB) nas sextas 14:10–17:30; na turma TA seria terça 14:10–17:30.",
  },
  {
    id: "30000000-0000-4000-8000-000000000008",
    code: "MED05009",
    department: "DCM",
    name: "Clínica Médica II",
    color: "#047857",
    shift: "manha",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: "Rodízio clínico matutino diário (Seg–Sex 08:00–12:10).",
  },
  {
    id: "30000000-0000-4000-8000-000000000009",
    code: "MED05010",
    department: "DCM",
    name: "Clínica Médica III",
    color: "#15803d",
    shift: "manha",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: "Rodízio clínico matutino diário (Seg–Sex 08:00–12:10).",
  },
  {
    id: "30000000-0000-4000-8000-000000000010",
    code: "XMED05001",
    department: "DSC",
    name: "Medicina de Família e Comunidade I",
    color: "#0d9488",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
  {
    id: "30000000-0000-4000-8000-000000000011",
    code: "MED05005",
    department: "DCM",
    name: "Ética Médica",
    color: "#475569",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
  {
    id: "30000000-0000-4000-8000-000000000012",
    code: "XMED05002",
    department: "DCM",
    name: "Geriatria",
    color: "#c2410c",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
  {
    id: "30000000-0000-4000-8000-000000000013",
    code: "MED05004",
    department: "DCLC",
    name: "Técnica Operatória",
    color: "#dc2626",
    shift: "tarde",
    periodicity: "semestral",
    syllabus_status: "pendente",
    notes: null,
  },
];

export const MOCK_SUBJECT_SEMESTERS: SubjectSemester[] = [
  // 2027.1
  {
    id: "40000000-0000-4000-8000-000000000001",
    subject_id: "30000000-0000-4000-8000-000000000001",
    semester_id: SEMESTER_IDS["2027.1"],
    class_group: "TABCDE",
    enrollment_status: "confirmada",
    weekly_schedule_json: MORNING_WEEKDAYS,
  },
  {
    id: "40000000-0000-4000-8000-000000000002",
    subject_id: "30000000-0000-4000-8000-000000000002",
    semester_id: SEMESTER_IDS["2027.1"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 1, start: "13:20", end: "15:50" }],
  },
  {
    id: "40000000-0000-4000-8000-000000000003",
    subject_id: "30000000-0000-4000-8000-000000000003",
    semester_id: SEMESTER_IDS["2027.1"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 1, start: "15:50", end: "17:30" }],
  },
  {
    id: "40000000-0000-4000-8000-000000000004",
    subject_id: "30000000-0000-4000-8000-000000000004",
    semester_id: SEMESTER_IDS["2027.1"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 3, start: "13:20", end: "15:00" }],
  },
  // MED05002 (Anual) — 2027.1 (Quinta 14:10–15:50)
  {
    id: "40000000-0000-4000-8000-000000000005",
    subject_id: "30000000-0000-4000-8000-000000000005",
    semester_id: SEMESTER_IDS["2027.1"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "confirmada",
    weekly_schedule_json: [{ day: 4, start: "14:10", end: "15:50" }],
  },
  {
    id: "40000000-0000-4000-8000-000000000006",
    subject_id: "30000000-0000-4000-8000-000000000006",
    semester_id: SEMESTER_IDS["2027.1"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 4, start: "15:50", end: "18:20" }],
  },
  {
    id: "40000000-0000-4000-8000-000000000007",
    subject_id: "30000000-0000-4000-8000-000000000007",
    semester_id: SEMESTER_IDS["2027.1"],
    class_group: "TD (eq. TB)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 5, start: "14:10", end: "17:30" }],
  },

  // 2027.2
  {
    id: "40000000-0000-4000-8000-000000000008",
    subject_id: "30000000-0000-4000-8000-000000000008",
    semester_id: SEMESTER_IDS["2027.2"],
    class_group: "TABCDE",
    enrollment_status: "confirmada",
    weekly_schedule_json: MORNING_WEEKDAYS,
  },
  {
    id: "40000000-0000-4000-8000-000000000009",
    subject_id: "30000000-0000-4000-8000-000000000009",
    semester_id: SEMESTER_IDS["2027.2"],
    class_group: "TABCDE",
    enrollment_status: "confirmada",
    weekly_schedule_json: MORNING_WEEKDAYS,
  },
  // MED05002 (Anual) — 2027.2 (Terça 14:10–15:50)
  {
    id: "40000000-0000-4000-8000-000000000014",
    subject_id: "30000000-0000-4000-8000-000000000005",
    semester_id: SEMESTER_IDS["2027.2"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "confirmada",
    weekly_schedule_json: [{ day: 2, start: "14:10", end: "15:50" }],
  },
  {
    id: "40000000-0000-4000-8000-000000000010",
    subject_id: "30000000-0000-4000-8000-000000000010",
    semester_id: SEMESTER_IDS["2027.2"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [
      { day: 1, start: "14:10", end: "16:40" },
      { day: 3, start: "14:10", end: "16:40" },
    ],
  },
  {
    id: "40000000-0000-4000-8000-000000000011",
    subject_id: "30000000-0000-4000-8000-000000000011",
    semester_id: SEMESTER_IDS["2027.2"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 2, start: "15:50", end: "17:30" }],
  },
  {
    id: "40000000-0000-4000-8000-000000000012",
    subject_id: "30000000-0000-4000-8000-000000000012",
    semester_id: SEMESTER_IDS["2027.2"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 2, start: "17:30", end: "20:30" }],
  },
  {
    id: "40000000-0000-4000-8000-000000000013",
    subject_id: "30000000-0000-4000-8000-000000000013",
    semester_id: SEMESTER_IDS["2027.2"],
    class_group: "TAB (prev. TD)",
    enrollment_status: "prevista",
    weekly_schedule_json: [{ day: 5, start: "13:20", end: "15:00" }],
  },
];

function makeEvent(
  index: number,
  semesterCode: SemesterCode,
  start_date: string,
  end_date: string,
  event_type: CalendarEventType,
  title: string,
  description: string
): CalendarEvent {
  const padded = String(index).padStart(12, "0");
  return {
    id: `50000000-0000-4000-8000-${padded}`,
    semester_id: SEMESTER_IDS[semesterCode],
    title,
    description,
    event_type,
    start_date,
    end_date,
    all_day: true,
    subject_id: null,
    source: "institucional",
    assessment_weight: null,
    google_event_id: null,
    google_calendar_id: null,
    last_calendar_sync_at: null,
  };
}

export const MOCK_CALENDAR_EVENTS: CalendarEvent[] = [
  // 2027.1 (28 eventos)
  makeEvent(
    1,
    "2027.1",
    "2027-01-11",
    "2027-01-27",
    "matricula",
    "Renovação de Matrícula 2027/1 (1ª a 3ª Fase e Ajuste)",
    "Período oficial de matrícula e ajuste de grade do 1º semestre de 2027 na UFCSPA."
  ),
  makeEvent(
    2,
    "2027.1",
    "2027-02-02",
    "2027-02-02",
    "feriado",
    "Feriado: Navegantes",
    "Feriado municipal em Porto Alegre — Nossa Senhora dos Navegantes."
  ),
  makeEvent(
    3,
    "2027.1",
    "2027-02-08",
    "2027-02-10",
    "feriado",
    "Feriado: Carnaval (até 14h de 10/02)",
    "Ponto facultativo / recesso de Carnaval até 14h de quarta-feira de cinzas (10/02)."
  ),
  makeEvent(
    4,
    "2027.1",
    "2027-02-22",
    "2027-02-22",
    "marco",
    "Início do 1º Período Letivo 2027",
    "Abertura oficial das aulas do 5º semestre (2027/1)."
  ),
  makeEvent(
    5,
    "2027.1",
    "2027-02-22",
    "2027-03-19",
    "matricula",
    "Solicitação de Matrícula Extraordinária 2027/1 (SEI)",
    "Prazo para solicitação de matrícula extraordinária via processo no SEI."
  ),
  makeEvent(
    6,
    "2027.1",
    "2027-03-02",
    "2027-03-29",
    "matricula",
    "Cancelamento/Trancamento de Disciplinas 2027/1 (SEI)",
    "Prazo para cancelamento ou trancamento de disciplinas via SEI."
  ),
  makeEvent(
    7,
    "2027.1",
    "2027-03-17",
    "2027-03-17",
    "evento",
    "Divulgação do Cronograma de Atividades Complementares",
    "Publicação do calendário institucional de atividades complementares."
  ),
  makeEvent(
    8,
    "2027.1",
    "2027-03-23",
    "2027-03-23",
    "evento",
    "Feira das Ligas Acadêmicas (dia letivo)",
    "Apresentação das ligas acadêmicas da UFCSPA — mantém-se dia letivo."
  ),
  makeEvent(
    9,
    "2027.1",
    "2027-03-26",
    "2027-03-26",
    "feriado",
    "Feriado: Paixão de Cristo",
    "Feriado nacional — Sexta-feira Santa."
  ),
  makeEvent(
    10,
    "2027.1",
    "2027-03-27",
    "2027-03-27",
    "nao_letivo",
    "Dia Não Letivo",
    "Sábado seguinte à Paixão de Cristo sem atividades letivas."
  ),
  makeEvent(
    11,
    "2027.1",
    "2027-04-21",
    "2027-04-21",
    "feriado",
    "Feriado: Tiradentes",
    "Feriado nacional de Tiradentes."
  ),
  makeEvent(
    12,
    "2027.1",
    "2027-04-22",
    "2027-04-22",
    "evento",
    "Divulgação de Edital de Monitoria 2027/2",
    "Publicação do edital de seleção de monitores para o segundo semestre de 2027."
  ),
  makeEvent(
    13,
    "2027.1",
    "2027-05-01",
    "2027-05-01",
    "feriado",
    "Feriado: Dia do Trabalho",
    "Feriado nacional — Dia Internacional dos Trabalhadores."
  ),
  makeEvent(
    14,
    "2027.1",
    "2027-05-22",
    "2027-05-22",
    "evento",
    "UFCSPA Acolhe",
    "Evento institucional de integração e acolhimento da comunidade acadêmica."
  ),
  makeEvent(
    15,
    "2027.1",
    "2027-05-27",
    "2027-05-27",
    "feriado",
    "Feriado: Corpus Christi",
    "Feriado de Corpus Christi."
  ),
  makeEvent(
    16,
    "2027.1",
    "2027-05-28",
    "2027-05-29",
    "nao_letivo",
    "Dias Não Letivos",
    "Sexta e sábado subsequentes ao feriado de Corpus Christi."
  ),
  makeEvent(
    17,
    "2027.1",
    "2027-06-24",
    "2027-06-24",
    "nao_letivo",
    "Dia Não Letivo: Jogo da Seleção Brasileira (Copa Feminina)",
    "Suspensão das atividades letivas em razão de jogo da Seleção Brasileira na Copa do Mundo Feminina."
  ),
  makeEvent(
    18,
    "2027.1",
    "2027-06-26",
    "2027-06-26",
    "marco",
    "Término do 1º Período Letivo 2027 (letivo só pela manhã — jogo em POA)",
    "Último dia letivo de 2027/1 com expediente apenas no turno da manhã devido a jogo em Porto Alegre."
  ),
  makeEvent(
    19,
    "2027.1",
    "2027-07-01",
    "2027-07-01",
    "exame",
    "Exames Finais — Disciplinas de Quinta-feira",
    "Aplicação dos exames finais das disciplinas ministradas às quintas-feiras."
  ),
  makeEvent(
    20,
    "2027.1",
    "2027-07-02",
    "2027-07-02",
    "exame",
    "Exames Finais — Disciplinas de Sexta-feira",
    "Aplicação dos exames finais das disciplinas ministradas às sextas-feiras."
  ),
  makeEvent(
    21,
    "2027.1",
    "2027-07-03",
    "2027-07-03",
    "exame",
    "Exames Finais — Disciplinas de Sábado (manhã)",
    "Aplicação dos exames finais das disciplinas de sábado pela manhã."
  ),
  makeEvent(
    22,
    "2027.1",
    "2027-07-05",
    "2027-07-05",
    "nao_letivo",
    "Sem Exames — Jogo da Copa em Porto Alegre",
    "Interrupção do calendário de exames devido a partida da Copa em Porto Alegre."
  ),
  makeEvent(
    23,
    "2027.1",
    "2027-07-06",
    "2027-07-06",
    "exame",
    "Exames Finais — Disciplinas de Terça-feira",
    "Aplicação dos exames finais das disciplinas ministradas às terças-feiras."
  ),
  makeEvent(
    24,
    "2027.1",
    "2027-07-07",
    "2027-07-07",
    "exame",
    "Exames Finais — Disciplinas de Quarta-feira",
    "Aplicação dos exames finais das disciplinas ministradas às quartas-feiras."
  ),
  makeEvent(
    25,
    "2027.1",
    "2027-07-08",
    "2027-07-08",
    "nao_letivo",
    "Sem Exames — Jogo da Copa em Porto Alegre",
    "Interrupção do calendário de exames devido a partida da Copa em Porto Alegre."
  ),
  makeEvent(
    26,
    "2027.1",
    "2027-07-09",
    "2027-07-09",
    "exame",
    "Exames Finais — Disciplinas de Segunda-feira",
    "Aplicação dos exames finais das disciplinas ministradas às segundas-feiras."
  ),
  makeEvent(
    27,
    "2027.1",
    "2027-07-10",
    "2027-08-01",
    "recesso",
    "Recesso Acadêmico",
    "Recesso entre o 1º e o 2º período letivo de 2027."
  ),
  makeEvent(
    28,
    "2027.1",
    "2027-07-13",
    "2027-07-13",
    "marco",
    "Data final para fechamento de notas 2027/1",
    "Prazo limite docente para lançamento e consolidação de conceitos de 2027/1."
  ),

  // 2027.2 (18 eventos)
  makeEvent(
    29,
    "2027.2",
    "2027-07-15",
    "2027-07-29",
    "matricula",
    "Renovação de Matrícula 2027/2 (1ª a 3ª Fase e Ajuste)",
    "Período oficial de matrícula e ajuste de grade do 2º semestre de 2027."
  ),
  makeEvent(
    30,
    "2027.2",
    "2027-08-02",
    "2027-08-02",
    "marco",
    "Início do 2º Período Letivo 2027",
    "Abertura oficial das aulas do 6º semestre (2027/2)."
  ),
  makeEvent(
    31,
    "2027.2",
    "2027-08-02",
    "2027-08-26",
    "matricula",
    "Trancamento/Cancelamento/Matrícula Extraordinária 2027/2 (SEI)",
    "Prazo unificado de alterações de matrícula via SEI para 2027/2."
  ),
  makeEvent(
    32,
    "2027.2",
    "2027-09-06",
    "2027-09-06",
    "nao_letivo",
    "Dia Não Letivo",
    "Segunda-feira anterior ao feriado de 7 de setembro."
  ),
  makeEvent(
    33,
    "2027.2",
    "2027-09-07",
    "2027-09-07",
    "feriado",
    "Feriado: Independência da República",
    "Feriado nacional — 7 de Setembro."
  ),
  makeEvent(
    34,
    "2027.2",
    "2027-09-20",
    "2027-09-20",
    "feriado",
    "Feriado: Revolução Farroupilha",
    "Feriado estadual no Rio Grande do Sul — Dia do Gaúcho."
  ),
  makeEvent(
    35,
    "2027.2",
    "2027-10-11",
    "2027-10-11",
    "nao_letivo",
    "Dia Não Letivo",
    "Segunda-feira anterior ao feriado de 12 de outubro."
  ),
  makeEvent(
    36,
    "2027.2",
    "2027-10-12",
    "2027-10-12",
    "feriado",
    "Feriado: Nossa Senhora Aparecida",
    "Feriado nacional — Padroeira do Brasil."
  ),
  makeEvent(
    37,
    "2027.2",
    "2027-10-20",
    "2027-10-22",
    "evento",
    "XIII Mostra de Ensino, Pesquisa e Extensão",
    "Evento científico anual da UFCSPA."
  ),
  makeEvent(
    38,
    "2027.2",
    "2027-10-29",
    "2027-10-29",
    "feriado",
    "Feriado: Dia do Servidor Público",
    "Feriado / ponto facultativo do Dia do Servidor Público."
  ),
  makeEvent(
    39,
    "2027.2",
    "2027-10-30",
    "2027-10-30",
    "nao_letivo",
    "Dia Não Letivo",
    "Sábado subsequente ao Dia do Servidor Público."
  ),
  makeEvent(
    40,
    "2027.2",
    "2027-11-01",
    "2027-11-01",
    "nao_letivo",
    "Dia Não Letivo",
    "Segunda-feira anterior ao feriado de Finados."
  ),
  makeEvent(
    41,
    "2027.2",
    "2027-11-02",
    "2027-11-02",
    "feriado",
    "Feriado: Finados",
    "Feriado nacional de Finados."
  ),
  makeEvent(
    42,
    "2027.2",
    "2027-11-15",
    "2027-11-15",
    "feriado",
    "Feriado: Proclamação da República",
    "Feriado nacional — 15 de Novembro."
  ),
  makeEvent(
    43,
    "2027.2",
    "2027-11-20",
    "2027-11-20",
    "feriado",
    "Feriado: Dia da Consciência Negra",
    "Feriado nacional — Dia de Zumbi e da Consciência Negra."
  ),
  makeEvent(
    44,
    "2027.2",
    "2027-12-13",
    "2027-12-13",
    "marco",
    "Término do 2º Período Letivo 2027",
    "Último dia letivo do 6º semestre (2027/2)."
  ),
  makeEvent(
    45,
    "2027.2",
    "2027-12-14",
    "2027-12-20",
    "exame",
    "Período de Exames Finais 2027/2",
    "Semana de aplicação dos exames finais do 2º semestre de 2027."
  ),
  makeEvent(
    46,
    "2027.2",
    "2027-12-21",
    "2027-12-21",
    "marco",
    "Data final para fechamento de notas 2027/2",
    "Prazo limite docente para lançamento e consolidação de conceitos de 2027/2."
  ),
];

export const INITIAL_MEDHUB_DATA: MedHubDataSnapshot = {
  semesters: MOCK_SEMESTERS,
  subjects: MOCK_SUBJECTS,
  subjectSemesters: MOCK_SUBJECT_SEMESTERS,
  calendarEvents: MOCK_CALENDAR_EVENTS,
  syllabusTopics: [],
  classes: [],
  notionNotes: [],
  reviewItems: [],
};

// ============================================================================
// Labels e helpers de formatação (pt-BR)
// ============================================================================

export const WEEKDAY_SHORT: Record<WeeklyScheduleSlot["day"], string> = {
  1: "Seg",
  2: "Ter",
  3: "Qua",
  4: "Qui",
  5: "Sex",
  6: "Sáb",
};

export const WEEKDAY_FULL: Record<WeeklyScheduleSlot["day"], string> = {
  1: "Segunda-feira",
  2: "Terça-feira",
  3: "Quarta-feira",
  4: "Quinta-feira",
  5: "Sexta-feira",
  6: "Sábado",
};

export const MONTH_NAMES_PT: Record<number, string> = {
  1: "Janeiro",
  2: "Fevereiro",
  3: "Março",
  4: "Abril",
  5: "Maio",
  6: "Junho",
  7: "Julho",
  8: "Agosto",
  9: "Setembro",
  10: "Outubro",
  11: "Novembro",
  12: "Dezembro",
};

export const ENROLLMENT_STATUS_META: Record<
  EnrollmentStatus,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  confirmada: {
    label: "Confirmada",
    shortLabel: "Confirmada",
    badgeClass:
      "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70",
  },
  prevista: {
    label: "Prevista",
    shortLabel: "Prevista",
    badgeClass:
      "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70",
  },
  a_definir: {
    label: "A definir",
    shortLabel: "A definir",
    badgeClass:
      "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:ring-slate-700",
  },
};

export const EVENT_TYPE_META: Record<
  CalendarEventType,
  { label: string; badgeClass: string; dotClass: string }
> = {
  marco: {
    label: "Marco Letivo",
    badgeClass:
      "bg-teal-50 text-teal-800 ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800/70",
    dotClass: "bg-teal-600 dark:bg-teal-400",
  },
  matricula: {
    label: "Matrícula",
    badgeClass:
      "bg-blue-50 text-blue-800 ring-1 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800/70",
    dotClass: "bg-blue-600 dark:bg-blue-400",
  },
  feriado: {
    label: "Feriado",
    badgeClass:
      "bg-rose-50 text-rose-800 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70",
    dotClass: "bg-rose-600 dark:bg-rose-400",
  },
  nao_letivo: {
    label: "Não Letivo",
    badgeClass:
      "bg-orange-50 text-orange-800 ring-1 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-800/70",
    dotClass: "bg-orange-500 dark:bg-orange-400",
  },
  recesso: {
    label: "Recesso",
    badgeClass:
      "bg-sky-50 text-sky-800 ring-1 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70",
    dotClass: "bg-sky-500 dark:bg-sky-400",
  },
  exame: {
    label: "Exame Final",
    badgeClass:
      "bg-red-50 text-red-800 ring-1 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800/70",
    dotClass: "bg-red-600 dark:bg-red-400",
  },
  prova: {
    label: "Prova",
    badgeClass:
      "bg-amber-50 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-800/70",
    dotClass: "bg-amber-600 dark:bg-amber-400",
  },
  trabalho: {
    label: "Trabalho",
    badgeClass:
      "bg-cyan-50 text-cyan-900 ring-1 ring-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-200 dark:ring-cyan-800/70",
    dotClass: "bg-cyan-600 dark:bg-cyan-400",
  },
  seminario: {
    label: "Seminário",
    badgeClass:
      "bg-teal-50 text-teal-900 ring-1 ring-teal-300 dark:bg-teal-950/70 dark:text-teal-200 dark:ring-teal-800/70",
    dotClass: "bg-teal-600 dark:bg-teal-400",
  },
  evento: {
    label: "Evento UFCSPA",
    badgeClass:
      "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
  },
};

export const MASTERY_STATUS_META: Record<
  "nao_iniciado" | "em_estudo" | "revisao" | "dominado",
  { label: string; badgeClass: string }
> = {
  nao_iniciado: {
    label: "Não iniciado",
    badgeClass:
      "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:ring-slate-700",
  },
  em_estudo: {
    label: "Em estudo",
    badgeClass:
      "bg-blue-50 text-blue-800 ring-1 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800/70",
  },
  revisao: {
    label: "Em revisão",
    badgeClass:
      "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70",
  },
  dominado: {
    label: "Dominado",
    badgeClass:
      "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70",
  },
};

export const CLASS_TYPE_LABELS: Record<ClassType, string> = {
  teorica: "Teórica",
  pratica: "Prática",
  ambulatorio: "Ambulatório",
  seminario: "Seminário",
};

export const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  planejada: "Planejada",
  assistida: "Assistida",
  resumida: "Resumida",
};

export function formatScheduleSlots(slots: WeeklyScheduleSlot[]): string {
  if (!slots.length) return "Horário a definir";

  // Compacta Seg–Sex com mesmo horário
  const sorted = [...slots].sort((a, b) => a.day - b.day);
  if (
    sorted.length === 5 &&
    sorted.every(
      (s, idx) =>
        s.day === idx + 1 &&
        s.start === sorted[0].start &&
        s.end === sorted[0].end
    )
  ) {
    return `Seg–Sex ${sorted[0].start}–${sorted[0].end}`;
  }

  return sorted
    .map((s) => `${WEEKDAY_SHORT[s.day]} ${s.start}–${s.end}`)
    .join(" · ");
}

export function formatDatePtBR(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

export function formatDateRangePtBR(
  startDate: string,
  endDate: string
): string {
  if (startDate === endDate) {
    return formatDatePtBR(startDate);
  }
  const [sy, sm, sd] = startDate.split("-");
  const [ey, em, ed] = endDate.split("-");
  if (sy === ey && sm === em) {
    return `${sd} a ${ed}/${em}/${ey}`;
  }
  if (sy === ey) {
    return `${sd}/${sm} a ${ed}/${em}/${ey}`;
  }
  return `${formatDatePtBR(startDate)} a ${formatDatePtBR(endDate)}`;
}

export function getMonthFromIsoDate(isoDate: string): number {
  const parts = isoDate.split("-");
  return Number(parts[1] ?? "1");
}

export function getSemesterCodeById(
  semesterId: string,
  semesters: Semester[] = MOCK_SEMESTERS
): SemesterCode {
  return semesters.find((s) => s.id === semesterId)?.code ?? "2027.1";
}

export function diffDaysFromToday(
  targetIsoDate: string,
  referenceIsoDate: string
): number {
  const [ty, tm, td] = targetIsoDate.split("-").map(Number);
  const [ry, rm, rd] = referenceIsoDate.split("-").map(Number);
  const targetUtc = Date.UTC(ty, (tm ?? 1) - 1, td ?? 1);
  const refUtc = Date.UTC(ry, (rm ?? 1) - 1, rd ?? 1);
  return Math.round((targetUtc - refUtc) / 86_400_000);
}
