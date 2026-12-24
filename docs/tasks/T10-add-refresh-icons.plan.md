# T10 — Ikony „Dodaj” i „Odśwież”: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 1 i 2, `frontend-design` i `vercel-react-best-practices` w zadaniu 2, `web-design-guidelines` w zadaniu 3. Testy poniżej Architekt uruchomił na wzorcowej implementacji (362 zielone, `npm run check` OK, widok sprawdzony w Chromium przy 320, 360 i 1280 px); wzorca nie ma w repo.

**Cel:** „Dodaj” jest ikoną plus, a odświeżanie GitHuba ikoną w nagłówku.

**Architektura:** `GithubBar` rozpada się na `GithubRefreshButton` (ikona) i `GithubLimit` (tekst). Oddawanie fokusu do `main` wychodzi z `IconPanel` do wspólnego hooka `useReturnFocusToMain`. `App` układa to w nagłówku.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T10-add-refresh-icons.md`](T10-add-refresh-icons.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji. Istniejące testy zmieniają się wyłącznie tak, jak w diffach poniżej.

## Review Focus

1. **Fokus ginie, gdy inne okno usuwa kontrolkę** → zadanie 2, testy „moves focus to main when another window…”.
2. **Panel ustawień zamyka się, gdy znika sąsiednia ikona** → zadanie 2, „…and keeps the settings open”.
3. **Dotknięcie ikony nie daje znaku, że coś się dzieje** → zadanie 2, „says that a refresh is running until the result comes”.
4. **Limit GitHuba schowany albo pokazany bez repo** → zadanie 2, „shows the limit on the main screen only while a repo is on the board”.
5. **Plus ściśnięty przez `padding` z `.btn`** → testy tego nie widzą; zadanie 3, krok 2.

---

### Zadanie 1: Przycisk odświeżania, tekst limitu i hook fokusu (TDD)

**Pliki:** utwórz `src/ui/useReturnFocusToMain.ts`, `src/ui/GithubRefreshButton.tsx`, `src/ui/GithubRefreshButton.test.tsx`, `src/ui/GithubLimit.tsx`; przenieś `src/ui/GithubBar.test.tsx` → `src/ui/GithubLimit.test.tsx`; zmień `src/ui/IconPanel.tsx`, `src/ui/icons.tsx`. `GithubBar.tsx` zostaje do zadania 2, bo używa go `App`.

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t10-add-refresh-icons`; `npm ci`; `npm test`. Oczekiwane: 356 zielonych.
- [ ] **Krok 2: testy czerwone** — `git mv src/ui/GithubBar.test.tsx src/ui/GithubLimit.test.tsx`, potem:

```diff
--- a/src/ui/GithubLimit.test.tsx
+++ b/src/ui/GithubLimit.test.tsx
@@ -4,3 +4,3 @@
 import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
-import { GithubBar } from './GithubBar';
+import { GithubLimit } from './GithubLimit';
 
@@ -19,6 +19,6 @@
 
-describe('GithubBar — rate limit', () => {
+describe('GithubLimit — rate limit', () => {
   const bar = (blockedUntil: number | null) => (
     <StrictMode>
-      <GithubBar loading={false} blockedUntil={blockedUntil} onRefresh={() => {}} />
+      <GithubLimit blockedUntil={blockedUntil} />
     </StrictMode>
```

`src/ui/GithubRefreshButton.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GithubRefreshButton } from './GithubRefreshButton';

afterEach(cleanup);

it('ignores clicks while loading and keeps focus through the whole refresh', async () => {
  const user = userEvent.setup();
  const onRefresh = vi.fn();
  const { rerender } = render(<GithubRefreshButton loading={false} onRefresh={onRefresh} />);
  const button = screen.getByRole('button', { name: 'Odśwież dane z GitHuba' });
  expect(button.getAttribute('aria-disabled')).toBeNull();
  await user.click(button);
  expect(onRefresh).toHaveBeenCalledTimes(1);

  rerender(<GithubRefreshButton loading onRefresh={onRefresh} />);
  expect(screen.getByRole('button', { name: 'Pobieram dane…' })).toBe(button);
  expect(button.getAttribute('aria-disabled')).toBe('true');
  await user.click(button);
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(button);

  rerender(<GithubRefreshButton loading={false} onRefresh={onRefresh} />);
  expect(screen.getByRole('button', { name: 'Odśwież dane z GitHuba' })).toBe(button);
  expect(document.activeElement).toBe(button);
});
```

- [ ] **Krok 3:** `npx vitest run src/ui/GithubLimit.test.tsx src/ui/GithubRefreshButton.test.tsx` → czerwone (brak modułów).
- [ ] **Krok 4:** przenieś `useLayoutEffect` z `IconPanel` do hooka (element zapamiętaj przy montowaniu, fokus sprawdzaj w sprzątaniu) i użyj go w `IconPanel` oraz `GithubRefreshButton`. `GithubLimit` przejmuje z `GithubBar` stan `now`, `MAX_TIMEOUT` i licznik czasu. Dodaj `RefreshIcon` i `PlusIcon`.
- [ ] **Krok 5:** ta sama komenda oraz `npx vitest run src/ui/IconPanel.test.tsx` → zielone. Commit `feat: add refresh icon button and focus hook`.

### Zadanie 2: Nagłówek, plus i wiersz filtra (TDD)

**Pliki:** utwórz `src/ui/ShowAllButton.tsx`; zmień `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`, `src/ui/AddProjectForm.tsx`; usuń `src/ui/GithubBar.tsx`.

- [ ] **Krok 1: testy czerwone** — zapisz zmianę do pliku poza repo i nałóż `git apply <plik>` albo wprowadź ją w edytorze:

```diff
--- a/src/ui/App.test.tsx
+++ b/src/ui/App.test.tsx
@@ -163,5 +163,3 @@ describe('App', () => {
     );
-    expect(
-      screen.getByText('Brak projektów. Wpisz nazwę powyżej i wybierz „Dodaj”.'),
-    ).toBeDefined();
+    expect(screen.getByText('Brak projektów. Wpisz nazwę powyżej i wybierz plus.')).toBeDefined();
     expect(screen.getByRole('form', { name: 'Dodaj projekt' })).toBeDefined();
@@ -590,3 +588,2 @@ describe('App — GitHub', () => {
     if (reply) setReply(reply);
-    await openSettings(user);
     await user.click(await screen.findByRole('button', { name: refresh }));
@@ -598,2 +595,3 @@ describe('App — GitHub', () => {
     expect(storage.getItem(STORAGE_KEY)).toBe(raw);
+    await openSettings(user);
     await user.click(button('Eksportuj kopię'));
@@ -602,12 +600,57 @@ describe('App — GitHub', () => {
 
-  it('hides the refresh button without repos and on a read error', async () => {
-    const { user } = setup(JSON.stringify({ version: 1, projects: [idea] }));
-    await openSettings(user);
-    expect(screen.queryByRole('button', { name: refresh })).toBeNull();
+  it('hides the refresh button without repos and on a read error', () => {
+    const anyRefresh = () => screen.queryByRole('button', { name: /GitHuba|Pobieram/ });
+    setup(JSON.stringify({ version: 1, projects: [idea] }));
+    expect(anyRefresh()).toBeNull();
     cleanup();
     const { asked } = setup('{');
-    await openSettings(user);
-    expect(screen.queryByRole('button', { name: refresh })).toBeNull();
+    expect(anyRefresh()).toBeNull();
     expect(asked()).toEqual([]);
   });
+
+  it('says that a refresh is running until the result comes', async () => {
+    let answer: (result: GithubFetchResult) => void = () => {};
+    const github = createGithubService({
+      client: { fetchSnapshot: () => new Promise((resolve) => (answer = resolve)) },
+      cache: createGithubCache(createMemoryStorage()),
+      now: () => 1000,
+    });
+    const raw = JSON.stringify({ version: 1, projects: [consol] });
+    const service = makeService(createMemoryStorage({ [STORAGE_KEY]: raw }));
+    render(<App service={service} github={github} theme={lightTheme()} />);
+    const snapshot = { fetchedAt: 1000, commits: [], pulls: [], morePulls: false };
+    expect(button('Pobieram dane…')).toBeDefined();
+    expect(status()).toBe('');
+    await act(async () => answer({ ok: true, snapshot }));
+    expect(status()).toBe('');
+
+    await userEvent.setup().click(button(refresh));
+    expect(status()).toBe('Pobieram dane z GitHuba…');
+    await act(async () => answer({ ok: true, snapshot }));
+    expect(status()).toBe('Odświeżono dane z GitHuba.');
+  });
+
+  it('shows the limit on the main screen only while a repo is on the board', () => {
+    const blockedUntil = Date.now() + 600_000;
+    const cache = createGithubCache(createMemoryStorage());
+    cache.save({ blockedUntil, snapshots: new Map() });
+    const github = createGithubService({
+      client: { fetchSnapshot: () => new Promise(() => {}) },
+      cache,
+      now: () => Date.now(),
+    });
+    const storage = createMemoryStorage({
+      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [consol] }),
+    });
+    const service = makeService(storage);
+    render(<App service={service} github={github} theme={lightTheme()} />);
+    const limit = () => screen.queryByText(/^Limit zapytań GitHuba/);
+    expect(screen.queryByRole('dialog')).toBeNull();
+    expect(limit()).not.toBeNull();
+    for (const raw of [JSON.stringify({ version: 1, projects: [idea] }), '{']) {
+      storage.setItem(STORAGE_KEY, raw);
+      act(() => service.refresh());
+      expect(limit()).toBeNull();
+    }
+  });
 });
@@ -636,3 +679,2 @@ describe('App — GitHub messages and focus after T06', () => {
     const user = userEvent.setup();
-    await openSettings(user);
     await user.click(await screen.findByRole('button', { name: refresh }));
@@ -645,3 +687,3 @@ describe('App — GitHub messages and focus after T06', () => {
     ['removes the last repo', JSON.stringify({ version: 1, projects: [noRepo] })],
-  ])('moves focus to the panel when another window %s', async (_, raw) => {
+  ])('moves focus to main when another window %s and keeps the settings open', async (_, raw) => {
     const storage = createMemoryStorage();
@@ -663,8 +705,8 @@ describe('App — GitHub messages and focus after T06', () => {
 
-    await openSettings(userEvent.setup());
     button('Pobieram dane…').focus();
     update(raw);
-    expect(document.activeElement).toBe(panel('Ustawienia i dane'));
+    expect(document.activeElement).toBe(screen.getByRole('main'));
 
     update(JSON.stringify({ version: 1, projects: [consol] }));
+    await openSettings(userEvent.setup());
     button('Eksportuj kopię').focus();
@@ -744,9 +786,8 @@ describe('App — icon toolbar and theme', () => {
       screen.queryByRole('button', { name: 'Importuj kopię' }),
-      screen.queryByRole('button', { name: 'Pobieram dane…' }),
     ];
-    expect(tools()).toEqual([null, null, null, null]);
+    expect(tools()).toEqual([null, null, null]);
     await openSettings(user);
-    expect(tools().map((tool) => tool !== null)).toEqual([false, true, true, true]);
+    expect(tools().map((tool) => tool !== null)).toEqual([false, true, true]);
     await openFilter(user);
-    expect(tools().map((tool) => tool !== null)).toEqual([true, false, false, false]);
+    expect(tools().map((tool) => tool !== null)).toEqual([true, false, false]);
     expect(button('Wszystkie 5').getAttribute('aria-pressed')).toBe('true');
@@ -792,2 +833,23 @@ describe('App — icon toolbar and theme', () => {
 
+  it.each([
+    ['Wyczyść filtr', 'Aktywne 2', []],
+    ['Pokaż wszystkie', 'Pomysły 0', [{ ...seedProjects[0]!, status: 'idea' as const }]],
+  ])('moves focus to main when another window hides „%s”', async (name, filter, projects) => {
+    const { user, storage, service } = setup();
+    await chooseFilter(user, filter);
+    button(name).focus();
+    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, projects }));
+    act(() => service.refresh());
+    expect(screen.queryByRole('button', { name })).toBeNull();
+    expect(document.activeElement).toBe(screen.getByRole('main'));
+  });
+
+  it('moves focus to main when another window breaks the data under the add form', () => {
+    const { storage, service } = setup();
+    screen.getByLabelText('Nowy projekt').focus();
+    storage.setItem(STORAGE_KEY, '{');
+    act(() => service.refresh());
+    expect(document.activeElement).toBe(screen.getByRole('main'));
+  });
+
   it('switches the theme without touching the projects', async () => {
```

- [ ] **Krok 2:** `npx vitest run src/ui/App.test.tsx` → 13 czerwonych.
- [ ] **Krok 3:** przebuduj `App` według specyfikacji i usuń `GithubBar.tsx`. Ikona odświeżania ma stały `key`, jak oba `IconPanel`. W `handleGithubRefresh` komunikat „Pobieram dane z GitHuba…” zastępuje dzisiejsze czyszczenie.
- [ ] **Krok 4:** w `AddProjectForm` wstaw `PlusIcon` z `aria-label="Dodaj"` i podepnij hook do elementu `form`. `AddProjectForm.test.tsx` przechodzi bez zmian.
- [ ] **Krok 5:** style w `App.css`:
  - `.app__bar` dostaje `flex-wrap: wrap`, a `.app__tools` `margin-left: auto`.
  - `.add-form__row` traci `flex-wrap`, pole ma `flex: 1 1 0`.
  - Plus: `flex: none`, szerokość 44 px i `padding: 0` z selektorem mocniejszym niż `.btn`, np. `.add-form__row .add-form__submit`.
  - `.icon-button[aria-disabled='true']` (także `:hover`) w kolorach wyłączonego `.btn`; obrót `svg` tylko na ikonie odświeżania, a w `prefers-reduced-motion: reduce` `animation: none`.
  - `.github-bar` znika, `.github-bar__limit` zmienia się w `.github-limit`.
- [ ] **Krok 6:** `npx vitest run src/ui` → zielone. Commit `feat: move GitHub refresh to a header icon and add with a plus`.

### Zadanie 3: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check` → wszystko zielone, 362 testy. `git grep GithubBar -- src` → brak wyników.
- [ ] **Krok 2:** `npm run build`; `npm run preview`; Chromium, 320, 360 i 1280 px, oba motywy: ikona plus ma 20 px w przycisku 44 × 44 px, ikony na telefonie w drugim wierszu, brak poziomego przewijania, całość klawiaturą. Odświeżanie obejrzyj ze spowolnioną siecią, z ograniczonym ruchem i z odpowiedzią 403 (`x-ratelimit-remaining: 0`). Opis do raportu.
- [ ] **Krok 3:** przejrzyj zmiany w `src/ui/` wg `web-design-guidelines`.
- [ ] **Krok 4:** push, PR z szablonu. Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
