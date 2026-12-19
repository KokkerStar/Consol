import type { Project } from './project';

const SEED_UPDATED_AT = Date.UTC(2026, 11, 19);

export const seedProjects: readonly Project[] = [
  {
    id: 'learnter',
    name: 'Learnter',
    status: 'done',
    stage: 'Etap 1 zamknięty (T01–T28)',
    nextStep: 'Przy powrocie: nowa specyfikacja w repo Learnter',
    recentChanges: [
      { date: '2026-12-19', text: 'T28 — szybka notatka do powtórki' },
      { date: '2026-12-19', text: 'T27 — zmiana nazwy repo i adresu' },
    ],
    links: {
      repo: 'https://github.com/KokkerStar/Learnter',
      pr: null,
      deploy: 'https://kokkerstar.github.io/Learnter/',
    },
    notes: '',
    updatedAt: SEED_UPDATED_AT,
  },
  {
    id: 'ideas',
    name: 'Ideas',
    status: 'done',
    stage: 'Etap 1 zamknięty (T01–T16)',
    nextStep: 'Przy powrocie: nowa specyfikacja; synchronizacja odłożona',
    recentChanges: [
      { date: '2026-12-19', text: 'T16 — status „W trakcie”' },
      { date: '2026-12-19', text: 'T15 — ręczna kolejność kart' },
    ],
    links: {
      repo: 'https://github.com/KokkerStar/Ideas',
      pr: null,
      deploy: 'https://kokkerstar.github.io/Ideas/',
    },
    notes: '',
    updatedAt: SEED_UPDATED_AT,
  },
  {
    id: 'menu',
    name: 'Menu',
    status: 'almostDone',
    stage: 'T26 — odejmowanie zapasów',
    nextStep: 'Specyfikacja i wdrożenie T26, potem T27 (ilości na karcie)',
    recentChanges: [
      { date: '2026-12-19', text: 'T25 — przyciski „Edytuj” i „Usuń” obok nazwy' },
      { date: '2026-12-19', text: 'T24 — pasek ikon w nagłówku' },
    ],
    links: {
      repo: 'https://github.com/KokkerStar/Menu',
      pr: null,
      deploy: 'https://kokkerstar.github.io/Menu/',
    },
    notes: '',
    updatedAt: SEED_UPDATED_AT,
  },
  {
    id: 'capital',
    name: 'Kapitał i budżet',
    status: 'active',
    stage: 'Etap 1 — T07 pulpit kapitału',
    nextStep: 'Budowniczy: T07 (wykres, suma, legenda %)',
    recentChanges: [
      { date: '2026-12-19', text: 'T06 — wyceny i historia pozycji' },
      { date: '2026-12-19', text: 'T02 — PWA i GitHub Pages' },
    ],
    links: {
      repo: 'https://github.com/KokkerStar/Capital',
      pr: null,
      deploy: 'https://kokkerstar.github.io/Capital/',
    },
    notes: '',
    updatedAt: SEED_UPDATED_AT,
  },
  {
    id: 'consol',
    name: 'Consol',
    status: 'active',
    stage: 'T01 — szkielet i tablica kart',
    nextStep: 'Akceptacja AGENTS.md, PLAN.md i T01',
    recentChanges: [{ date: '2026-12-19', text: 'Plan i specyfikacja T01' }],
    links: {
      repo: 'https://github.com/KokkerStar/Consol',
      pr: null,
      deploy: null,
    },
    notes: '',
    updatedAt: SEED_UPDATED_AT,
  },
];
