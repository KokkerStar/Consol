# T09 — Pasek ikon i motyw ciemny: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 1–4, `frontend-design` w zadaniu 2, `vercel-react-best-practices` w zadaniach 3 i 4, `web-design-guidelines` w zadaniu 5. Testy poniżej Architekt uruchomił na wzorcowej implementacji (356 zielonych, `npm run check` OK, widok sprawdzony w Chromium przy 360 i 1280 px w obu motywach); wzorca nie ma w repo.

**Cel:** filtr i narzędzia danych chowają się w panelach za ikonami, a motyw jasny lub ciemny wybiera system albo użytkownik.

**Architektura:** `storage/themeStore` czyta i zapisuje wybór, `app/themeService` łączy go z motywem systemu, `ui/applyTheme` ustawia go na stronie, a `main.tsx` to składa. `ui/IconPanel` trzyma całe zachowanie panelu (otwarcie, zamykanie, fokus); `App` tylko wkłada do niego istniejące komponenty.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T09-toolbar-theme.md`](T09-toolbar-theme.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji. Istniejące testy zmieniają się wyłącznie tak, jak w zadaniu 4.

## Review Focus

1. **Import nieosiągalny przy uszkodzonym zapisie** → zadanie 4, „overwrites unreadable data only after confirmation”.
2. **Fokus ginie, gdy inne okno usuwa ikonę albo przycisk GitHuba** → zadanie 4, „moves focus to main when another window breaks the data under the filter panel” i „moves focus to the panel when another window…”.
3. **Escape zamyka panel razem z podglądem importu** → zadanie 4, „closes the import preview first and the panel second on Escape”.
4. **Skrypt startowy i aplikacja wybierają różne motywy** → zadania 1 i 2, zablokowany zapis przy ciemnym systemie.
5. **Biały tekst na jasnym akcencie w ciemnym motywie** → zadanie 2, test kontrastu.

---

### Zadanie 1: Logika motywu (TDD)

**Pliki:** utwórz `src/storage/themeStore.ts`, `src/storage/themeStore.test.ts`, `src/app/themeService.ts`, `src/app/themeService.test.ts`.

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t09-toolbar-theme`; `npm ci`; `npm test`. Oczekiwane: 316 zielonych.
- [ ] **Krok 2: testy czerwone** — `src/storage/themeStore.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createMemoryStorage, openStorage } from './projectRepository';
import { createThemeStore, THEME_KEY } from './themeStore';

describe('themeStore', () => {
  it.each(['light', 'dark'] as const)('keeps the choice: %s', (theme) => {
    const storage = createMemoryStorage();
    expect(createThemeStore(storage).save(theme)).toBe(true);
    expect(storage.getItem(THEME_KEY)).toBe(theme);
    expect(createThemeStore(storage).load()).toBe(theme);
  });

  it('ignores a missing and an unknown value', () => {
    expect(createThemeStore(createMemoryStorage()).load()).toBeNull();
    expect(createThemeStore(createMemoryStorage({ [THEME_KEY]: 'blue' })).load()).toBeNull();
  });

  it('survives a blocked storage', () => {
    const store = createThemeStore(
      openStorage(() => {
        throw new Error('blocked');
      }),
    );
    expect(store.load()).toBeNull();
    expect(store.save('dark')).toBe(false);
  });
});
```

`src/app/themeService.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createMemoryStorage, openStorage } from '../storage/projectRepository';
import { createThemeStore, THEME_KEY } from '../storage/themeStore';
import { createThemeService, type Theme } from './themeService';

function setup(saved?: string, storage = createMemoryStorage(saved ? { [THEME_KEY]: saved } : {})) {
  let current: Theme = 'light';
  let notify = () => {};
  const service = createThemeService({
    store: createThemeStore(storage),
    system: {
      get: () => current,
      subscribe: (listener) => {
        notify = listener;
        return () => {};
      },
    },
  });
  const listener = vi.fn();
  const unsubscribe = service.subscribe(listener);
  const setSystem = (theme: Theme) => {
    current = theme;
    notify();
  };
  return { service, storage, listener, unsubscribe, setSystem };
}

describe('themeService', () => {
  it('follows the system until the first choice', () => {
    const { service, storage, listener, setSystem } = setup();
    expect(service.getState()).toBe('light');
    setSystem('dark');
    expect(service.getState()).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.getItem(THEME_KEY)).toBeNull();

    service.setTheme('dark');
    expect(storage.getItem(THEME_KEY)).toBe('dark');
    setSystem('light');
    expect(service.getState()).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('starts from the saved choice', () => {
    expect(setup('dark').service.getState()).toBe('dark');
    expect(setup('blue').service.getState()).toBe('light');
  });

  it('takes over a choice made or cleared in another window', () => {
    const { service, storage, listener } = setup();
    storage.setItem(THEME_KEY, 'dark');
    service.reload();
    expect(service.getState()).toBe('dark');
    storage.setItem(THEME_KEY, '');
    service.reload();
    expect(service.getState()).toBe('light');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('changes the theme in this window when saving fails', () => {
    const blocked = openStorage(() => {
      throw new Error('blocked');
    });
    const { service, setSystem } = setup(undefined, blocked);
    service.setTheme('dark');
    setSystem('light');
    expect(service.getState()).toBe('dark');
  });

  it('stops notifying after unsubscribe', () => {
    const { service, listener, unsubscribe } = setup();
    unsubscribe();
    service.setTheme('dark');
    expect(listener).not.toHaveBeenCalled();
  });
});
```

- [ ] **Krok 3:** `npx vitest run src/storage/themeStore.test.ts src/app/themeService.test.ts` → czerwone (brak modułów).
- [ ] **Krok 4:** napisz oba moduły. Usługa pamięta wybór w pamięci, więc działa też po nieudanym zapisie; słuchacze dostają sygnał tylko przy zmianie motywu.
- [ ] **Krok 5:** ta sama komenda → zielone. Commit `feat: add theme store and service`.

### Zadanie 2: Motyw na stronie (TDD)

**Pliki:** utwórz `src/theme.test.ts`, `src/ui/applyTheme.ts`, `src/ui/applyTheme.test.ts`; zmień `index.html`, `src/ui/App.css`, `vite.config.ts`.

- [ ] **Krok 1:** w `vite.config.ts` dopisz do `test`:

```ts
// Domyślnie Vitest podaje pusty tekst zamiast treści plików CSS.
css: { include: /\.css\?raw$/ },
```

- [ ] **Krok 2: testy czerwone** — `src/theme.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import css from './ui/App.css?raw';
import applyThemeSource from './ui/applyTheme.ts?raw';

describe('theme script in index.html', () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1] ?? '';

  function run(getItem: () => string | null, systemDark: boolean) {
    const root = { dataset: {} as Record<string, string> };
    const matchMedia = (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' && systemDark,
    });
    const localStorage = { getItem };
    new Function('document', 'localStorage', 'matchMedia', 'window', script)(
      { documentElement: root },
      localStorage,
      matchMedia,
      { localStorage, matchMedia },
    );
    return root.dataset.theme;
  }

  it.each([
    ['dark', false, 'dark'],
    ['light', true, 'light'],
    [null, true, 'dark'],
    [null, false, 'light'],
    ['blue', true, 'dark'],
  ])('saved %s, dark system %s: %s', (saved, systemDark, expected) => {
    expect(run(() => saved, systemDark)).toBe(expected);
  });

  it('follows the system when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    expect(run(blocked, false)).toBe('light');
    expect(run(blocked, true)).toBe('dark');
  });

  it('reads the key used by the app, before the app starts', () => {
    expect(script).toContain("'consol.theme.v1'");
    expect(indexHtml.indexOf('<script>')).toBeLessThan(indexHtml.indexOf('</head>'));
  });
});

describe('theme colors', () => {
  const colorsOf = (block: string) =>
    Object.fromEntries(
      [...block.matchAll(/--(?:color|status)-([\w-]+):\s*(#[0-9a-f]{6})/g)].map(
        ([, name, value]) => [name, value],
      ),
    ) as Record<string, string>;
  const light = colorsOf(/:root \{([^}]*)\}/.exec(css)?.[1] ?? '');
  const dark = colorsOf(/:root\[data-theme='dark'\] \{([^}]*)\}/.exec(css)?.[1] ?? '');

  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a: string, b: string): number {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
    return (high + 0.05) / (low + 0.05);
  }

  /** [tekst, tła, na których stoi] */
  const texts: [string, string[]][] = [
    ['text', ['bg', 'surface', 'link-hover', 'error-bg']],
    ['text-muted', ['bg', 'surface', 'border']],
    ['link-text', ['surface', 'link-bg', 'link-hover']],
    ['error', ['surface', 'link-bg', 'error-bg']],
    ['on-accent', ['focus', 'focus-hover', 'error', 'error-hover']],
    ['active-text', ['active-bg']],
    ['almostDone-text', ['almostDone-bg']],
    ['done-text', ['done-bg', 'surface']],
    ['idea-text', ['idea-bg']],
  ];

  it.each([
    ['light', light],
    ['dark', dark],
  ])('are readable: %s', (_, colors) => {
    for (const [text, backgrounds] of texts) {
      for (const background of backgrounds) {
        const ratio = contrast(colors[text]!, colors[background]!);
        expect(ratio, `${text} na ${background}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const [line, background] of [
      ['focus', 'bg'],
      ['focus', 'surface'],
      ['input-border', 'surface'],
    ] as const) {
      const ratio = contrast(colors[line]!, colors[background]!);
      expect(ratio, `${line} na ${background}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('defines every color in both themes and only as variables', () => {
    expect(Object.keys(light)).toHaveLength(25);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
    const rules = css.replace(/:root(?:\[[^\]]*\])? \{[^}]*\}/g, '');
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b(?=[^{}]*;)|rgba?\(/i);
  });

  it('matches the browser bar with the page background', () => {
    expect(applyThemeSource).toContain(`light: '${light.bg}'`);
    expect(applyThemeSource).toContain(`dark: '${dark.bg}'`);
  });
});
```

`src/ui/applyTheme.test.ts`:

```ts
// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { applyTheme } from './applyTheme';

it('marks the page and colors the browser bar', () => {
  document.head.innerHTML = '<meta name="theme-color" content="#f4f6f9" />';
  const color = () => document.querySelector('meta')!.getAttribute('content');
  applyTheme('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(color()).toBe('#0f172a');
  applyTheme('light');
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(color()).toBe('#f4f6f9');
});
```

- [ ] **Krok 3:** `npx vitest run src/theme.test.ts src/ui/applyTheme.test.ts` → czerwone.
- [ ] **Krok 4:** napisz `applyTheme` i skrypt w `index.html` (zwykły `<script>` po `<title>`, `try` tylko wokół odczytu `localStorage`). W `App.css` dodaj `color-scheme`, `--color-on-accent` i blok `:root[data-theme='dark']` z wartościami ze specyfikacji. Przenieś do zmiennych także cienie i tło licznika wybranego filtra (`rgba(...)`): test przepuszcza kolory tylko w blokach `:root`.
- [ ] **Krok 5:** ta sama komenda oraz `npx vitest run src/pwa.test.ts` → zielone. Commit `feat: add dark theme colors and startup script`.

### Zadanie 3: `ThemeToggle` i `IconPanel` (TDD)

**Pliki:** utwórz `src/ui/icons.tsx`, `src/ui/ThemeToggle.tsx`, `src/ui/ThemeToggle.test.tsx`, `src/ui/IconPanel.tsx`, `src/ui/IconPanel.test.tsx`; zmień `src/ui/App.css`.

- [ ] **Krok 1: testy czerwone** — `src/ui/ThemeToggle.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ThemeToggle } from './ThemeToggle';

afterEach(cleanup);

it('marks the current theme and reports every choice', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<ThemeToggle theme="dark" onChange={onChange} />);
  const group = within(screen.getByRole('group', { name: 'Motyw' }));
  const light = group.getByRole('button', { name: 'Jasny motyw' });
  const dark = group.getByRole('button', { name: 'Ciemny motyw' });
  expect([light, dark].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  await user.click(light);
  await user.click(dark);
  expect(onChange.mock.calls).toEqual([['light'], ['dark']]);
});
```

`src/ui/IconPanel.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IconPanel } from './IconPanel';

const outside = vi.fn();

function view(withPanels = true) {
  return (
    <StrictMode>
      {withPanels ? (
        <>
          <IconPanel icon={<svg />} label="Filtr" title="Filtr statusu" badge={5}>
            {(close) => (
              <button type="button" onClick={close}>
                Wybierz
              </button>
            )}
          </IconPanel>
          <IconPanel icon={<svg />} label="Ustawienia" title="Dane">
            {() => <button type="button">Eksport</button>}
          </IconPanel>
        </>
      ) : null}
      <main tabIndex={-1}>
        <button type="button" onClick={outside}>
          Obok
        </button>
      </main>
    </StrictMode>
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const panel = () => screen.queryByRole('dialog');
let rerender: ReturnType<typeof render>['rerender'];
let user: ReturnType<typeof userEvent.setup>;

beforeEach(async () => {
  outside.mockReset();
  user = userEvent.setup();
  ({ rerender } = render(view()));
  await user.click(button('Filtr'));
});

afterEach(cleanup);

describe('IconPanel', () => {
  it('opens a named panel and moves focus into it', async () => {
    expect(screen.getByRole('dialog', { name: 'Filtr statusu' })).toBe(document.activeElement);
    expect(button('Filtr').getAttribute('aria-expanded')).toBe('true');
    expect(button('Filtr').textContent).toBe('5');
    expect(button('Ustawienia').textContent).toBe('');
    expect(screen.queryByRole('heading')).toBeNull();
    await user.tab();
    expect(document.activeElement).toBe(button('Zamknij: Filtr statusu'));
  });

  it.each<[string, () => Promise<void>]>([
    ['the icon', () => user.click(button('Filtr'))],
    ['the close button', () => user.click(button('Zamknij: Filtr statusu'))],
    ['Escape', () => user.keyboard('{Escape}')],
    ['its content', () => user.click(button('Wybierz'))],
  ])('closes with %s and returns focus to the icon', async (_, close) => {
    await close();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button('Filtr'));
    expect(button('Filtr').getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on a click outside, which still works', async () => {
    await user.click(button('Obok'));
    expect(panel()).toBeNull();
    expect(outside).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button('Obok'));
  });

  it('closes on a press on something that takes no focus', () => {
    fireEvent.pointerDown(document.body);
    expect(panel()).toBeNull();
  });

  it('closes when focus leaves it with Tab', async () => {
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(button('Wybierz'));
    expect(panel()).not.toBeNull();
    await user.tab();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button('Ustawienia'));
  });

  it('keeps one panel open', async () => {
    await user.click(button('Ustawienia'));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Dane' })).toBe(document.activeElement);
  });

  it('leaves Escape to its content when the content used it', () => {
    const event = createEvent.keyDown(button('Wybierz'), { key: 'Escape' });
    event.preventDefault();
    fireEvent(button('Wybierz'), event);
    expect(panel()).not.toBeNull();
  });

  it('stays open when the window loses focus', () => {
    fireEvent.blur(window);
    expect(panel()).not.toBeNull();
  });

  it('moves focus to main when it disappears', () => {
    rerender(view(false));
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('leaves focus alone when it disappears without it', async () => {
    await user.click(button('Obok'));
    rerender(view(false));
    expect(document.activeElement).toBe(button('Obok'));
  });
});
```

- [ ] **Krok 2:** `npx vitest run src/ui/ThemeToggle.test.tsx src/ui/IconPanel.test.tsx` → czerwone.
- [ ] **Krok 3:** napisz komponenty. Decyzje, których testy nie pokazują:
  - Trzy stany panelu: `closed`, `open`, `closing`. `close()` tylko ustawia `closing`, a fokus na ikonę przenosi `useLayoutEffect`. Funkcja czytająca `ref`, przekazana do `children` w renderze, nie przechodzi reguły `react-hooks/refs`.
  - Przy otwartym panelu `document` słucha `pointerdown` i `focusin`; zdarzenia z wnętrza komponentu (ikona i panel) są pomijane.
  - Fokus po odmontowaniu przenosi sprzątanie `useLayoutEffect`, jak w `GithubBar`.
- [ ] **Krok 4:** style: `position: relative` ma nagłówek, a nie `IconPanel`, dzięki czemu panel mieści się w szerokości strony i otwiera pod komunikatem.
- [ ] **Krok 5:** ta sama komenda → zielone. Commit `feat: add theme toggle and icon panel`.

### Zadanie 4: Nagłówek w `App` (TDD)

**Pliki:** zmień `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`, `src/ui/GithubBar.tsx`, `src/main.tsx`.

- [ ] **Krok 1: testy czerwone** — zapisz zmianę do pliku poza repo i nałóż `git apply --unidiff-zero <plik>` albo wprowadź ją w edytorze. `src/ui/App.test.tsx`:

```diff
--- a/src/ui/App.test.tsx
+++ b/src/ui/App.test.tsx
@@ -7,2 +7,3 @@ import { createGithubService } from '../app/githubService';
 import { createProjectService } from '../app/projectService';
+import { createThemeService } from '../app/themeService';
 import { parseBackup, serializeBackup } from '../domain/backup';
@@ -20,2 +21,3 @@ import {
 } from '../storage/projectRepository';
+import { createThemeStore, THEME_KEY } from '../storage/themeStore';
 import { App } from './App';
@@ -48,5 +50,36 @@ function idleGithub() {
 
+function lightTheme(storage: StorageLike = createMemoryStorage()) {
+  return createThemeService({
+    store: createThemeStore(storage),
+    system: { get: () => 'light', subscribe: () => () => {} },
+  });
+}
+
+type User = ReturnType<typeof userEvent.setup>;
+const filterIcon = () => screen.queryByRole('button', { name: /^Filtr: / });
+const settingsIcon = () => screen.getByRole('button', { name: 'Ustawienia i dane' });
+const panel = (name: string) => screen.queryByRole('dialog', { name });
+
+async function openFilter(user: User) {
+  if (panel('Filtr statusu') === null) await user.click(filterIcon()!);
+}
+
+async function chooseFilter(user: User, name: string) {
+  await openFilter(user);
+  await user.click(screen.getByRole('button', { name }));
+}
+
+async function openSettings(user: User) {
+  if (panel('Ustawienia i dane') === null) await user.click(settingsIcon());
+}
+
 describe('App', () => {
   it('renders the title and one card per project in board order', () => {
-    render(<App service={makeService(createMemoryStorage())} github={idleGithub()} />);
+    render(
+      <App
+        service={makeService(createMemoryStorage())}
+        github={idleGithub()}
+        theme={lightTheme()}
+      />,
+    );
     expect(screen.getByRole('heading', { level: 1, name: 'Consol' })).toBeDefined();
@@ -61,2 +94,3 @@ describe('App', () => {
         github={idleGithub()}
+        theme={lightTheme()}
       />,
@@ -72,3 +106,3 @@ describe('App', () => {
     const storage = createMemoryStorage();
-    render(<App service={makeService(storage)} github={idleGithub()} />);
+    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
 
@@ -82,3 +116,3 @@ describe('App', () => {
     cleanup();
-    render(<App service={makeService(storage)} github={idleGithub()} />);
+    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
     expect(screen.getByText('T27 — ilości na karcie')).toBeDefined();
@@ -89,3 +123,3 @@ describe('App', () => {
     const storage = createMemoryStorage();
-    render(<App service={makeService(storage)} github={idleGithub()} />);
+    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
     await user.type(screen.getByLabelText('Nowy projekt'), 'Nowy pomysł{Enter}');
@@ -100,3 +134,3 @@ describe('App', () => {
     cleanup();
-    render(<App service={makeService(storage)} github={idleGithub()} />);
+    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
     expect(names()).toEqual(expected);
@@ -106,3 +140,9 @@ describe('App', () => {
     const user = userEvent.setup();
-    render(<App service={makeService(createMemoryStorage())} github={idleGithub()} />);
+    render(
+      <App
+        service={makeService(createMemoryStorage())}
+        github={idleGithub()}
+        theme={lightTheme()}
+      />,
+    );
     await user.click(screen.getByRole('button', { name: 'Usuń Menu' }));
@@ -120,2 +160,3 @@ describe('App', () => {
         github={idleGithub()}
+        theme={lightTheme()}
       />,
@@ -133,3 +174,3 @@ describe('App', () => {
     const other = makeService(storage);
-    render(<App service={service} github={idleGithub()} />);
+    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
     await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
@@ -150,7 +191,3 @@ describe('App — status filter', () => {
   const button = (name: string) => screen.getByRole('button', { name });
-  const pressed = () =>
-    within(screen.getByRole('group', { name: 'Filtr statusu' }))
-      .getAllByRole('button')
-      .filter((b) => b.getAttribute('aria-pressed') === 'true')
-      .map((b) => b.textContent);
+  const selected = () => filterIcon()?.getAttribute('aria-label');
   const status = () => screen.getByRole('status').textContent;
@@ -166,3 +203,3 @@ describe('App — status filter', () => {
     const other = makeService(storage);
-    render(<App service={service} github={idleGithub()} />);
+    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
     return { user: userEvent.setup(), storage, service, other };
@@ -178,8 +215,8 @@ describe('App — status filter', () => {
     const { user, service } = setup();
-    await user.click(button('Aktywne 2'));
+    await chooseFilter(user, 'Aktywne 2');
     expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
-    expect(document.activeElement).toBe(button('Aktywne 2'));
+    expect(document.activeElement).toBe(filterIcon());
     cleanup();
-    render(<App service={service} github={idleGithub()} />);
-    expect(pressed()).toEqual(['Wszystkie 5']);
+    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
+    expect(selected()).toBe('Filtr: Wszystkie, projekty: 5');
     expect(names()).toHaveLength(5);
@@ -189,3 +226,3 @@ describe('App — status filter', () => {
     const { user } = setup();
-    await user.click(button('Pomysły 0'));
+    await chooseFilter(user, 'Pomysły 0');
     expect(screen.getByText('Brak projektów w filtrze „Pomysły”.')).toBeDefined();
@@ -198,3 +235,3 @@ describe('App — status filter', () => {
     setup([]);
-    expect(screen.queryByRole('group', { name: 'Filtr statusu' })).toBeNull();
+    expect(filterIcon()).toBeNull();
     cleanup();
@@ -204,5 +241,6 @@ describe('App — status filter', () => {
         github={idleGithub()}
+        theme={lightTheme()}
       />,
     );
-    expect(screen.queryByRole('group', { name: 'Filtr statusu' })).toBeNull();
+    expect(filterIcon()).toBeNull();
   });
@@ -210,10 +248,9 @@ describe('App — status filter', () => {
   it.each([
-    ['Aktywne 2', 'Wszystkie 6'],
-    ['Pomysły 0', 'Pomysły 1'],
-  ])('shows a project added under the filter %s', async (filter, selected) => {
+    ['Aktywne 2', 'Filtr: Wszystkie, projekty: 6'],
+    ['Pomysły 0', 'Filtr: Pomysły, projekty: 1'],
+  ])('shows a project added under the filter %s', async (filter, expected) => {
     const { user } = setup();
-    await user.click(button(filter));
+    await chooseFilter(user, filter);
     await user.type(screen.getByLabelText('Nowy projekt'), 'Nowy{Enter}');
-    expect(pressed()).toEqual([selected]);
-    expect(button('Pomysły 1')).toBeDefined();
+    expect(selected()).toBe(expected);
     expect(names()).toContain('Nowy');
@@ -224,3 +261,3 @@ describe('App — status filter', () => {
     const { user } = setup();
-    await user.click(button('Prawie gotowe 1'));
+    await chooseFilter(user, 'Prawie gotowe 1');
     await user.click(button('Edytuj Menu'));
@@ -231,4 +268,4 @@ describe('App — status filter', () => {
     expect(document.activeElement).toBe(screen.getByRole('main'));
-    expect(button('Prawie gotowe 0')).toBeDefined();
-    await user.click(button('Zakończone 3'));
+    expect(selected()).toBe('Filtr: Prawie gotowe, projekty: 0');
+    await chooseFilter(user, 'Zakończone 3');
     expect(status()).toBe('');
@@ -239,3 +276,3 @@ describe('App — status filter', () => {
     const { user } = setup();
-    await user.click(button('Prawie gotowe 1'));
+    await chooseFilter(user, 'Prawie gotowe 1');
     await user.click(button('Edytuj Menu'));
@@ -249,3 +286,3 @@ describe('App — status filter', () => {
     await typeStage(user);
-    await user.click(button('Aktywne 2'));
+    await chooseFilter(user, 'Aktywne 2');
     expect(names()).toEqual(['Consol', 'Kapitał i budżet', 'Menu']);
@@ -259,3 +296,3 @@ describe('App — status filter', () => {
     const { user, service, other } = setup();
-    await user.click(button('Prawie gotowe 1'));
+    await chooseFilter(user, 'Prawie gotowe 1');
     await typeStage(user);
@@ -263,3 +300,3 @@ describe('App — status filter', () => {
     act(() => service.refresh());
-    expect(button('Prawie gotowe 0')).toBeDefined();
+    expect(selected()).toBe('Filtr: Prawie gotowe, projekty: 0');
     expect(stage().value).toBe('Niezapisane');
@@ -276,3 +313,3 @@ describe('App — status filter', () => {
     expect(document.activeElement).toBe(stage());
-    expect(button('Wszystkie 4')).toBeDefined();
+    expect(selected()).toBe('Filtr: Wszystkie, projekty: 4');
     await user.click(button('Zamknij'));
@@ -311,3 +348,3 @@ describe('App — status filter', () => {
     act(() => service.refresh());
-    await user.click(button('Aktywne 2'));
+    await chooseFilter(user, 'Aktywne 2');
     expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
@@ -356,3 +393,3 @@ describe('App — backup', () => {
     const other = makeService(storage);
-    render(<App service={service} github={idleGithub()} />);
+    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
     return { user: userEvent.setup(), storage, service, other };
@@ -362,2 +399,3 @@ describe('App — backup', () => {
     const file = new File([serializeBackup(imported, 1000)], 'kopia.json');
+    await openSettings(user);
     await user.upload(screen.getByLabelText('Plik kopii'), file);
@@ -374,2 +412,3 @@ describe('App — backup', () => {
     const { user } = setup();
+    await openSettings(user);
     await user.click(button('Eksportuj kopię'));
@@ -384,3 +423,3 @@ describe('App — backup', () => {
     const { user, storage } = setup();
-    await user.click(button('Aktywne 2'));
+    await chooseFilter(user, 'Aktywne 2');
     await chooseBackup(user);
@@ -388,3 +427,4 @@ describe('App — backup', () => {
     expect(names()).toEqual(['Menu', 'Ideas']);
-    expect(button('Wszystkie 2').getAttribute('aria-pressed')).toBe('true');
+    expect(filterIcon()?.getAttribute('aria-label')).toBe('Filtr: Wszystkie, projekty: 2');
+    expect(panel('Ustawienia i dane')).toBeNull();
     expect(status()).toBe('Zaimportowano kopię. Liczba projektów: 2.');
@@ -392,3 +432,3 @@ describe('App — backup', () => {
     cleanup();
-    render(<App service={makeService(storage)} github={idleGithub()} />);
+    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
     expect(names()).toEqual(['Menu', 'Ideas']);
@@ -408,2 +448,3 @@ describe('App — backup', () => {
     await user.click(within(form).getByRole('button', { name: 'Anuluj' }));
+    await chooseBackup(user);
     await user.click(button('Zastąp projekty'));
@@ -431,8 +472,18 @@ describe('App — messages and focus after T05', () => {
     const user = userEvent.setup();
-    render(<App service={makeService(createMemoryStorage())} github={idleGithub()} />);
-    const input = screen.getByLabelText('Plik kopii');
-    await user.upload(input, new File([serializeBackup(seedProjects, 1000)], 'kopia.json'));
+    render(
+      <App
+        service={makeService(createMemoryStorage())}
+        github={idleGithub()}
+        theme={lightTheme()}
+      />,
+    );
+    await openSettings(user);
+    await user.upload(
+      screen.getByLabelText('Plik kopii'),
+      new File([serializeBackup(seedProjects, 1000)], 'kopia.json'),
+    );
     await user.click(await screen.findByRole('button', { name: 'Zastąp projekty' }));
     expect(status()).toBe('Zaimportowano kopię. Liczba projektów: 5.');
-    await user.upload(input, new File(['{'], 'zly.json'));
+    await openSettings(user);
+    await user.upload(screen.getByLabelText('Plik kopii'), new File(['{'], 'zly.json'));
     expect((await screen.findByRole('alert')).textContent).toBe('To nie jest plik kopii Consola.');
@@ -441,6 +492,7 @@ describe('App — messages and focus after T05', () => {
 
-  it('keeps focus on the export button when another window breaks the data', () => {
+  it('keeps focus on the export button when another window breaks the data', async () => {
     const storage = createMemoryStorage();
     const service = makeService(storage);
-    render(<App service={service} github={idleGithub()} />);
+    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
+    await openSettings(userEvent.setup());
     const exportButton = button('Eksportuj kopię');
@@ -488,3 +540,3 @@ describe('App — GitHub', () => {
       <StrictMode>
-        <App service={makeService(storage)} github={github} />
+        <App service={makeService(storage)} github={github} theme={lightTheme()} />
       </StrictMode>,
@@ -538,2 +590,3 @@ describe('App — GitHub', () => {
     if (reply) setReply(reply);
+    await openSettings(user);
     await user.click(await screen.findByRole('button', { name: refresh }));
@@ -549,4 +602,5 @@ describe('App — GitHub', () => {
 
-  it('hides the refresh button without repos and on a read error', () => {
-    setup(JSON.stringify({ version: 1, projects: [idea] }));
+  it('hides the refresh button without repos and on a read error', async () => {
+    const { user } = setup(JSON.stringify({ version: 1, projects: [idea] }));
+    await openSettings(user);
     expect(screen.queryByRole('button', { name: refresh })).toBeNull();
@@ -554,2 +608,3 @@ describe('App — GitHub', () => {
     const { asked } = setup('{');
+    await openSettings(user);
     expect(screen.queryByRole('button', { name: refresh })).toBeNull();
@@ -579,4 +634,6 @@ describe('App — GitHub messages and focus after T06', () => {
     });
-    render(<App service={makeService(storage)} github={github} />);
-    await userEvent.click(await screen.findByRole('button', { name: refresh }));
+    render(<App service={makeService(storage)} github={github} theme={lightTheme()} />);
+    const user = userEvent.setup();
+    await openSettings(user);
+    await user.click(await screen.findByRole('button', { name: refresh }));
     expect(await screen.findByText('Odświeżono dane z GitHuba. Repo z błędem: 1.')).toBeDefined();
@@ -588,3 +645,3 @@ describe('App — GitHub messages and focus after T06', () => {
     ['removes the last repo', JSON.stringify({ version: 1, projects: [noRepo] })],
-  ])('moves focus to main when another window %s', (_, raw) => {
+  ])('moves focus to the panel when another window %s', async (_, raw) => {
     const storage = createMemoryStorage();
@@ -598,3 +655,3 @@ describe('App — GitHub messages and focus after T06', () => {
       <StrictMode>
-        <App service={service} github={github} />
+        <App service={service} github={github} theme={lightTheme()} />
       </StrictMode>,
@@ -606,5 +663,6 @@ describe('App — GitHub messages and focus after T06', () => {
 
+    await openSettings(userEvent.setup());
     button('Pobieram dane…').focus();
     update(raw);
-    expect(document.activeElement).toBe(screen.getByRole('main'));
+    expect(document.activeElement).toBe(panel('Ustawienia i dane'));
 
@@ -640,3 +698,3 @@ describe('App — role prompts', () => {
     const user = userEvent.setup();
-    render(<App service={makeService(storage)} github={github} />);
+    render(<App service={makeService(storage)} github={github} theme={lightTheme()} />);
     expect(prompts('Consol')).toEqual(['Architekt', 'Budowniczy', 'Review']);
@@ -664 +722,81 @@ describe('App — role prompts', () => {
 });
+
+describe('App — icon toolbar and theme', () => {
+  const button = (name: string) => screen.getByRole('button', { name });
+  const seedRaw = JSON.stringify({ version: 1, projects: seedProjects });
+
+  function setup() {
+    const storage = createMemoryStorage({ [STORAGE_KEY]: seedRaw });
+    const service = makeService(storage);
+    render(
+      <StrictMode>
+        <App service={service} github={idleGithub()} theme={lightTheme(storage)} />
+      </StrictMode>,
+    );
+    return { user: userEvent.setup(), storage, service };
+  }
+
+  it('keeps the tools out of the page until a panel is opened', async () => {
+    const { user } = setup();
+    const tools = () => [
+      screen.queryByRole('group', { name: 'Filtr statusu' }),
+      screen.queryByRole('button', { name: 'Eksportuj kopię' }),
+      screen.queryByRole('button', { name: 'Importuj kopię' }),
+      screen.queryByRole('button', { name: 'Pobieram dane…' }),
+    ];
+    expect(tools()).toEqual([null, null, null, null]);
+    await openSettings(user);
+    expect(tools().map((tool) => tool !== null)).toEqual([false, true, true, true]);
+    await openFilter(user);
+    expect(tools().map((tool) => tool !== null)).toEqual([true, false, false, false]);
+    expect(button('Wszystkie 5').getAttribute('aria-pressed')).toBe('true');
+  });
+
+  it('names the selected filter above the board and clears it', async () => {
+    const { user } = setup();
+    expect(screen.queryByText(/^Filtr: /)).toBeNull();
+    await chooseFilter(user, 'Aktywne 2');
+    expect(panel('Filtr statusu')).toBeNull();
+    expect(screen.getByText('Filtr: Aktywne')).toBeDefined();
+    expect(filterIcon()!.textContent).toBe('2');
+    await user.click(button('Wyczyść filtr'));
+    expect(screen.queryByText(/^Filtr: /)).toBeNull();
+    expect(screen.getAllByRole('article')).toHaveLength(5);
+    expect(document.activeElement).toBe(screen.getByRole('main'));
+  });
+
+  it('closes the import preview first and the panel second on Escape', async () => {
+    const { user, storage } = setup();
+    await openSettings(user);
+    const file = new File([serializeBackup([], 1000)], 'kopia.json');
+    await user.upload(screen.getByLabelText('Plik kopii'), file);
+    await screen.findByRole('button', { name: 'Zastąp projekty' });
+    await user.keyboard('{Escape}');
+    expect(screen.queryByRole('button', { name: 'Zastąp projekty' })).toBeNull();
+    expect(document.activeElement).toBe(button('Importuj kopię'));
+    await user.keyboard('{Escape}');
+    expect(panel('Ustawienia i dane')).toBeNull();
+    expect(document.activeElement).toBe(settingsIcon());
+    expect(storage.getItem(STORAGE_KEY)).toBe(seedRaw);
+  });
+
+  it('moves focus to main when another window breaks the data under the filter panel', async () => {
+    const { user, storage, service } = setup();
+    await openFilter(user);
+    storage.setItem(STORAGE_KEY, '{');
+    act(() => service.refresh());
+    expect(filterIcon()).toBeNull();
+    expect(screen.getByRole('alert').textContent).toContain('otwórz „Ustawienia i dane”');
+    expect(document.activeElement).toBe(screen.getByRole('main'));
+  });
+
+  it('switches the theme without touching the projects', async () => {
+    const { user, storage } = setup();
+    expect(button('Jasny motyw').getAttribute('aria-pressed')).toBe('true');
+    await user.click(button('Ciemny motyw'));
+    expect(button('Ciemny motyw').getAttribute('aria-pressed')).toBe('true');
+    expect(button('Jasny motyw').getAttribute('aria-pressed')).toBe('false');
+    expect(storage.getItem(THEME_KEY)).toBe('dark');
+    expect(storage.getItem(STORAGE_KEY)).toBe(seedRaw);
+  });
+});
```

- [ ] **Krok 2:** `npx vitest run src/ui/App.test.tsx` → czerwone.
- [ ] **Krok 3:** przebuduj nagłówek w `App` według specyfikacji. Oba `IconPanel` mają stały `key`, bo ikona filtra bywa ukryta, a panel ustawień ma wtedy zostać otwarty. W `GithubBar` zamień `closest('main')` na `closest('[role="dialog"]')`.
- [ ] **Krok 4:** w `main.tsx` złóż `ThemeService`, wywołaj `applyTheme` przed `createRoot` i po każdej zmianie, a w obsłudze `storage` dodaj `THEME_KEY`.
- [ ] **Krok 5:** style paska, panelu i wiersza „Filtr: …”; usuń górne marginesy pasków przeniesionych do paneli.
- [ ] **Krok 6:** ta sama komenda → zielone. Commit `feat: move filter and data tools behind header icons`.

### Zadanie 5: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check` → wszystko zielone, 356 testów. `git grep "storage/" -- src/ui ":!*.test.*"` → brak wyników.
- [ ] **Krok 2:** `npm run build`; `npm run preview`; Chromium, 360 i 1280 px, oba motywy: panele, podgląd importu, klawiatura, brak poziomego przewijania. Błysk sprawdzaj z ciemnym wyborem przy jasnym systemie i spowolnioną siecią. Opis do raportu.
- [ ] **Krok 3:** przejrzyj zmiany w `src/ui/` wg `web-design-guidelines`.
- [ ] **Krok 4:** push, PR z szablonu. Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
