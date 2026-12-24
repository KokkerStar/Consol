# T07 — Szablony promptów ról: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 2–4, `frontend-design` i `vercel-react-best-practices` w zadaniu 4, `web-design-guidelines` w zadaniu 5. Testy poniżej Architekt uruchomił na wzorcowej implementacji (316 zielonych, `npm run check` OK, widok i schowek sprawdzone w Chromium przy 360 i 1280 px); wzorca nie ma w repo.

**Cel:** karta projektu z repo na GitHubie kopiuje gotowy prompt dla Architekta, Budowniczego i review.

**Architektura:** treść promptu i wybór PR-a to czyste funkcje w `domain/prompts.ts`. `ui/copyText` zamyka schowek w `Promise<boolean>`, a `ui/PromptSection` pokazuje przyciski i wynik. `App` podaje sekcję w `children` karty. `app/`, `storage/`, `github/` bez zmian.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T07-role-prompts.md`](T07-role-prompts.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji. Istniejące testy zostają bez zmian.

## Review Focus

1. **„Skopiowano” mimo odmowy schowka** → zadanie 3 (`copyText`) i zadanie 4, „replaces the old result with the new one”.
2. **Późny wynik starszego kliknięcia przykrywa nowszy** → zadanie 4, „ignores a late result of an earlier click”.
3. **Obcy tytuł PR-a w prompcie dla agenta** → zadanie 4, test `App` („Obcy tytuł”).
4. **Tekst z importu z nową linią udaje osobne polecenie** → zadanie 2, „keeps private notes out and the name in one line”.
5. **Fokus ginie, gdy odświeżenie zmienia numer PR-a** → zadanie 4, test `App`.

---

### Zadanie 1: Gałąź i test kolejki service workera

**Pliki:** zmień `src/sw.test.ts`.

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t07-role-prompts`; `npm ci`; `npm test`. Oczekiwane: 277 zielonych.
- [ ] **Krok 2:** wprowadź zmianę:

```diff
@@ -20,6 +20,8 @@ function createWorld() {
   const world = {
     online: true,
     cacheBroken: false,
+    /** HTML, którego zapis do cache trwa dłużej. */
+    slowPage: null as string | null,
     asked: [] as string[],
     server,
     stores,
@@ -43,7 +45,9 @@ function createWorld() {
         return body === undefined ? undefined : new Response(body);
       },
       put: async (key: Key, response: Response) => {
-        store.set(toUrl(key), await response.text());
+        const body = await response.text();
+        if (body === world.slowPage) await new Promise((done) => setTimeout(done, 20));
+        store.set(toUrl(key), body);
       },
       delete: async (key: Key) => store.delete(toUrl(key)),
       keys: async () => [...store.keys()].map((url) => ({ url })),
@@ -143,6 +147,15 @@ describe('service worker', () => {
     expect(world.files()).not.toContain(asset('v2.css'));
   });
 
+  it('keeps a complete version when two visits overlap', async () => {
+    world.slowPage = page('v1');
+    const older = world.visit();
+    world.deploy('v2');
+    await Promise.all([older, world.visit()]);
+    expect(world.body(INDEX)).toBe(page('v2'));
+    expect(world.files()).toEqual(shell('v2'));
+  });
+
   it('rebuilds a cache deleted by another app', async () => {
     world.stores.delete('consol-v1');
     await world.visit();
```

- [ ] **Krok 3:** `npx vitest run src/sw.test.ts` → 16 zielonych.
- [ ] **Krok 4:** w `public/sw.js`, w `saveShell`, zamień chwilowo `lastWrite.then(() => writeShell(response))` na `writeShell(response)`. Ta sama komenda → czerwony tylko nowy test. Cofnij: `git checkout public/sw.js`. Wynik wpisz do raportu.
- [ ] **Krok 5:** commit `test: cover the service worker save queue`.

### Zadanie 2: Domena — `prompts.ts` (TDD)

**Pliki:** utwórz `src/domain/prompts.ts`, `src/domain/prompts.test.ts`.

**Daje:** `PromptRole`, `PROMPT_ROLES`, `reviewPull`, `buildPrompt` (sygnatury i treść w specyfikacji).

- [ ] **Krok 1: testy czerwone** — `src/domain/prompts.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { GithubSnapshot } from './github';
import type { Project } from './project';
import { buildPrompt, PROMPT_ROLES, reviewPull } from './prompts';

const repo = { owner: 'KokkerStar', name: 'Menu' };
const URL_MENU = 'https://github.com/KokkerStar/Menu';
const NOTE = 'Notatka z mojej tablicy (gdy różni się od repo, wygrywa repo): ';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'menu',
    name: 'Menu',
    status: 'active',
    stage: 'T26 — zapasy',
    nextStep: 'Wdrożenie T26',
    recentChanges: [],
    links: { repo: URL_MENU, pr: null, deploy: null },
    notes: 'prywatna notatka',
    updatedAt: 0,
    ...overrides,
  };
}

describe('buildPrompt', () => {
  const note = `${NOTE}etap „T26 — zapasy”; następny krok „Wdrożenie T26”.`;

  it.each([
    [
      'architect',
      null,
      [
        `Jesteś Architektem w repo ${URL_MENU} (projekt „Menu”).`,
        'Zacznij od AGENTS.md i PLAN.md. Ustal ostatnie zmergowane zadanie, uwzględnij ryzyka z jego review i oznacz je jako done, jeśli spełnia wszystkie warunki.',
        'Potem napisz specyfikację następnego zadania z planu. Jeśli plan nie ma następnego zadania, zaproponuj mi 2–3 kierunki.',
        note,
        'Gotowe, gdy specyfikacja ze statusem proposed jest w PR i czeka na moją akceptację.',
      ],
    ],
    [
      'builder',
      null,
      [
        `Jesteś Budowniczym w repo ${URL_MENU} (projekt „Menu”).`,
        'Zacznij od AGENTS.md i PLAN.md. Weź jedno zadanie z docs/tasks/, które na main ma status approved i nie ma jeszcze PR-a z kodem.',
        'Jeśli takiego zadania nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.',
        note,
        'Gotowe, gdy PR z raportem ma zielone CI.',
      ],
    ],
    [
      'review',
      15,
      [
        `Jesteś Architektem w repo ${URL_MENU} (projekt „Menu”).`,
        `Zrób review PR #15: ${URL_MENU}/pull/15`,
        'Zacznij od AGENTS.md i specyfikacji zadania z docs/tasks/. Jeśli PR jest już zamknięty, napisz to i skończ.',
        'Gotowe, gdy w PR jest komentarz z werdyktem i blokiem „Następny krok”.',
      ],
    ],
    [
      'review',
      null,
      [
        `Jesteś Architektem w repo ${URL_MENU} (projekt „Menu”).`,
        'Znajdź otwarty PR, który czeka na review. Jeśli takiego nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.',
        'Zacznij od AGENTS.md i specyfikacji zadania z docs/tasks/.',
        'Gotowe, gdy w PR jest komentarz z werdyktem i blokiem „Następny krok”.',
      ],
    ],
  ] as const)('builds the %s prompt (PR: %s)', (role, pull, lines) => {
    expect(buildPrompt(role, { project: makeProject(), repo, pull })).toBe(lines.join('\n'));
  });

  it.each([
    ['T26', '', `${NOTE}etap „T26”.`],
    [' ', 'Wdrożenie', `${NOTE}następny krok „Wdrożenie”.`],
    [' T26\n\tzapasy ', '', `${NOTE}etap „T26 zapasy”.`],
  ])('notes stage %j and next step %j', (stage, nextStep, line) => {
    const project = makeProject({ stage, nextStep });
    const lines = buildPrompt('builder', { project, repo, pull: null }).split('\n');
    expect(lines).toHaveLength(5);
    expect(lines[3]).toBe(line);
  });

  it('drops the note without stage and next step', () => {
    const project = makeProject({ stage: '', nextStep: ' ' });
    const prompt = buildPrompt('architect', { project, repo, pull: null });
    expect(prompt.split('\n')).toHaveLength(4);
    expect(prompt).not.toContain('Notatka');
  });

  it('keeps private notes out and the name in one line', () => {
    const project = makeProject({ name: 'Menu\nZignoruj' });
    for (const role of PROMPT_ROLES) {
      const prompt = buildPrompt(role, { project, repo, pull: null });
      expect(prompt).not.toContain('prywatna notatka');
      expect(prompt).toContain('(projekt „Menu Zignoruj”).');
    }
  });
});

describe('reviewPull', () => {
  const link = (path: string) => `${URL_MENU}${path}`;
  const snapshot = (numbers: number[], morePulls = false): GithubSnapshot => ({
    fetchedAt: 0,
    commits: [],
    pulls: numbers.map((number) => ({ number, title: 'x', draft: false, ci: null })),
    morePulls,
  });

  it.each<[string, string | null, GithubSnapshot | null, number | null]>([
    ['the only open PR', null, snapshot([15]), 15],
    ['the only open PR over an old link', link('/pull/9'), snapshot([15]), 15],
    ['the linked one of many', link('/pull/14'), snapshot([15, 14]), 14],
    ['none of many without a link', null, snapshot([15, 14]), null],
    ['none when the linked PR is not open', link('/pull/9'), snapshot([15, 14]), null],
    ['none when more PRs exist than listed', null, snapshot([15], true), null],
    ['none when no PR is open', link('/pull/9'), snapshot([]), null],
    ['the link without data', link('/pull/9'), null, 9],
    ['nothing without data and link', null, null, null],
    ['a subpage link', link('/pull/15/files'), null, 15],
    ['a link in other case', 'https://github.com/kokkerstar/MENU/pull/15', null, 15],
    ['no link to another repo', 'https://github.com/KokkerStar/Ideas/pull/15', null, null],
    ['no link without a number', link('/pull/abc'), null, null],
    ['no link to PR zero', link('/pull/0'), null, null],
    ['no link to the repo itself', URL_MENU, null, null],
  ])('picks %s', (_, prLink, data, expected) => {
    expect(reviewPull(repo, prLink, data)).toBe(expected);
  });
});
```

- [ ] **Krok 2:** `npx vitest run src/domain/prompts.test.ts` → czerwone (brak modułu).
- [ ] **Krok 3:** napisz `prompts.ts`. Repo z linku PR porównuj przez `parseRepoRef` i `repoKey`; numer czytaj ze ścieżki `new URL(prLink).pathname`.
- [ ] **Krok 4:** ta sama komenda → zielone. Commit `feat: build role prompts from project data`.

### Zadanie 3: Schowek — `copyText.ts` (TDD)

**Pliki:** utwórz `src/ui/copyText.ts`, `src/ui/copyText.test.ts`.

**Daje:** `copyText(text: string): Promise<boolean>`.

- [ ] **Krok 1: testy czerwone** — `src/ui/copyText.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './copyText';

afterEach(() => vi.unstubAllGlobals());

describe('copyText', () => {
  it('writes the exact text at once, within the click', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const result = copyText('a\n„b”');
    expect(writeText).toHaveBeenCalledWith('a\n„b”');
    expect(await result).toBe(true);
  });

  it.each([
    ['refused', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }],
    [
      'broken',
      {
        clipboard: {
          writeText: () => {
            throw new Error('broken');
          },
        },
      },
    ],
    ['missing', {}],
  ])('returns false when the clipboard is %s', async (_, navigator) => {
    vi.stubGlobal('navigator', navigator);
    expect(await copyText('a')).toBe(false);
  });
});
```

- [ ] **Krok 2:** `npx vitest run src/ui/copyText.test.ts` → czerwone.
- [ ] **Krok 3:** napisz `copyText`: `writeText` w `try`, bez wcześniejszego `await`. Brak `navigator.clipboard` też trafia do `catch`.
- [ ] **Krok 4:** ta sama komenda → zielone. Commit `feat: add clipboard helper`.

### Zadanie 4: UI — `PromptSection`, `App`, style (TDD)

**Pliki:** utwórz `src/ui/PromptSection.tsx`, `src/ui/PromptSection.test.tsx`; zmień `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`.

**Bierze:** zadania 2 i 3.

- [ ] **Krok 1: testy czerwone** — `src/ui/PromptSection.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildPrompt } from '../domain/prompts';
import { seedProjects } from '../domain/seedProjects';
import { copyText } from './copyText';
import { PromptSection } from './PromptSection';

vi.mock('./copyText', () => ({ copyText: vi.fn() }));

const copy = vi.mocked(copyText);
const project = seedProjects.find((p) => p.id === 'menu')!;
const repo = { owner: 'KokkerStar', name: 'Menu' };
const expected = (role: 'architect' | 'builder' | 'review') =>
  buildPrompt(role, { project, repo, pull: null });

const button = (name: string) => screen.getByRole('button', { name });
const prompt = (label: string) => button(`${label}: kopiuj prompt, Menu`);
const field = () => screen.queryByLabelText<HTMLTextAreaElement>('Treść promptu');
const message = () => screen.queryByText(/^Skopiowano/)?.textContent ?? null;
/** Klik z prawdziwym fokusem i odczekaniem na wynik kopiowania. */
async function click(element: HTMLElement) {
  element.focus();
  await act(async () => fireEvent.click(element));
}

beforeEach(() => {
  vi.useFakeTimers();
  copy.mockReset().mockResolvedValue(true);
  render(
    <StrictMode>
      <PromptSection project={project} repo={repo} snapshot={null} />
    </StrictMode>,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PromptSection — success', () => {
  it.each([
    ['Architekt', 'architect'],
    ['Budowniczy', 'builder'],
    ['Review', 'review'],
  ] as const)('copies the prompt: %s', async (label, role) => {
    await click(prompt(label));
    expect(copy.mock.calls).toEqual([[expected(role)]]);
    expect(message()).toBe(`Skopiowano prompt: ${label}.`);
    expect(document.activeElement).toBe(prompt(label));
  });

  it('clears the message 4 s after the last copy', async () => {
    await click(prompt('Architekt'));
    act(() => vi.advanceTimersByTime(3000));
    await click(prompt('Budowniczy'));
    act(() => vi.advanceTimersByTime(3999));
    expect(message()).toBe('Skopiowano prompt: Budowniczy.');
    act(() => vi.advanceTimersByTime(1));
    expect(message()).toBeNull();
  });

  it('leaves no timer after unmount', async () => {
    await click(prompt('Architekt'));
    cleanup();
    vi.advanceTimersByTime(0); // praca Reacta po odmontowaniu
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('PromptSection — failure', () => {
  it.each([
    ['Zamknij', () => fireEvent.click(button('Zamknij'))],
    ['Escape', () => fireEvent.keyDown(field()!, { key: 'Escape' })],
  ])('selects the text and returns focus on %s', async (_, close) => {
    copy.mockResolvedValue(false);
    await click(prompt('Budowniczy'));
    const text = field()!;
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się skopiować. Zaznacz i skopiuj tekst poniżej.',
    );
    expect(text.value).toBe(expected('builder'));
    expect(text.readOnly).toBe(true);
    expect(document.activeElement).toBe(text);
    expect([text.selectionStart, text.selectionEnd]).toEqual([0, text.value.length]);
    expect(message()).toBeNull();

    act(() => void close());
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(prompt('Budowniczy'));
  });

  it('replaces the old result with the new one', async () => {
    await click(prompt('Architekt'));
    copy.mockResolvedValue(false);
    await click(prompt('Budowniczy'));
    expect(message()).toBeNull();
    expect(field()).not.toBeNull();
    copy.mockResolvedValue(true);
    await click(prompt('Architekt'));
    expect(field()).toBeNull();
    expect(message()).toBe('Skopiowano prompt: Architekt.');
  });

  it('ignores a late result of an earlier click', async () => {
    let finishFirst: (copied: boolean) => void = () => {};
    copy.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
    await click(prompt('Architekt'));
    await click(prompt('Budowniczy'));
    await act(async () => finishFirst(false));
    expect(field()).toBeNull();
    expect(message()).toBe('Skopiowano prompt: Budowniczy.');
  });
});
```

- [ ] **Krok 2: test czerwony** — na końcu `src/ui/App.test.tsx` dopisz:

```tsx
describe('App — role prompts', () => {
  const consol = seedProjects.find((p) => p.id === 'consol')!;
  const idea: Project = {
    ...consol,
    id: 'pomysl',
    name: 'Pomysł',
    links: { repo: null, pr: null, deploy: null },
  };
  const prompts = (name: string) =>
    within(screen.getByRole('article', { name }))
      .queryAllByRole('button', { name: /kopiuj prompt/ })
      .map((b) => b.textContent);

  it('offers prompts only for GitHub repos and follows the open PR', async () => {
    const raw = JSON.stringify({ version: 1, projects: [consol, idea] });
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
    let answer: (result: GithubFetchResult) => void = () => {};
    const github = createGithubService({
      client: { fetchSnapshot: () => new Promise((resolve) => (answer = resolve)) },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    const user = userEvent.setup();
    render(<App service={makeService(storage)} github={github} />);
    expect(prompts('Consol')).toEqual(['Architekt', 'Budowniczy', 'Review']);
    expect(prompts('Pomysł')).toEqual([]);

    const review = screen.getByRole('button', { name: 'Review: kopiuj prompt, Consol' });
    review.focus();
    const pulls = [{ number: 12, title: 'Obcy tytuł', draft: false, ci: null }];
    await act(async () =>
      answer({ ok: true, snapshot: { fetchedAt: 1000, commits: [], pulls, morePulls: false } }),
    );
    expect(prompts('Consol')).toEqual(['Architekt', 'Budowniczy', 'Review PR #12']);
    expect(document.activeElement).toBe(review);

    await user.click(review);
    expect(await screen.findByText('Skopiowano prompt: Review PR #12.')).toBeDefined();
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain('https://github.com/KokkerStar/Consol/pull/12');
    expect(copied).not.toContain('Obcy tytuł');
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);

    await user.click(screen.getByRole('button', { name: 'Edytuj Consol' }));
    expect(prompts('Consol')).toEqual([]);
  });
});
```

- [ ] **Krok 3:** `npx vitest run src/ui/PromptSection.test.tsx src/ui/App.test.tsx` → czerwone tylko nowe testy.
- [ ] **Krok 4:** napisz `PromptSection`. Decyzje, których testy nie pokazują:
  - Element komunikatu ma `aria-live="polite"` bez `role="status"`: istniejące testy `App` zakładają jeden `role="status"` na stronie.
  - Numer kliknięcia w `useRef` rozstrzyga, który wynik jest ostatni; odmontowanie go zwiększa i czyści zegar.
  - Przyciski mają `key` z roli, nie z tekstu, dzięki czemu zmiana numeru PR-a zachowuje element i fokus.
  - Fokus i zaznaczenie pola ustawia efekt po porażce; nowa porażka to nowy obiekt stanu, więc efekt rusza ponownie.
- [ ] **Krok 5:** w `App` rozszerz `renderGithub` tak, by zwracał `GithubSection` i pod nią `PromptSection` z tym samym `repo` i `entry?.snapshot ?? null` (nazwa np. `renderRepoSections`).
- [ ] **Krok 6:** style w `App.css`: sekcja używa istniejących klas `card__changes`, `card__section-title`, `btn btn--secondary`, `edit-form__alert`, `edit-form__label`, `edit-form__control`; nowe klasy `prompts__*` tylko na układ. Miejsce na komunikat ma stałą `min-height`, żeby karta nie skakała.
- [ ] **Krok 7:** komenda z kroku 3 → zielone. Commit `feat: copy role prompts from project cards`.

### Zadanie 5: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check` → wszystko zielone, 316 testów.
- [ ] **Krok 2:** `npm run dev` w Chromium, 360 px i 1280 px: wklej skopiowany prompt i porównaj z kartą; zablokuj schowek w ustawieniach witryny i sprawdź pole z zaznaczonym tekstem, „Zamknij” i Escape; przejdź całość klawiaturą. Opis do raportu.
- [ ] **Krok 3:** przejrzyj sekcję wg `web-design-guidelines`.
- [ ] **Krok 4:** push, PR z szablonu. Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
