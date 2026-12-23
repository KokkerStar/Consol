# T08 — GitHub Pages i PWA

## Status

approved · kod zmergowany w PR #15 i opublikowany (2026-12-23); `done` po przeniesieniu projektów i teście na telefonie · zaakceptowane przez Dawida 2026-12-23 · plan: [`T08-pages-pwa.plan.md`](T08-pages-pwa.plan.md)

## Cel

Consol działa pod `https://kokkerstar.github.io/Consol/`, da się go zainstalować na telefonie i komputerze, a po pierwszej wizycie otwiera się też bez sieci. Każdy merge na `main` sam publikuje nową wersję. Przy okazji zamykamy trzy luki z review T06: komunikat udający sukces, nieaktualny tekst o limicie i zgubiony fokus.

## Kontekst

- Zakres, warstwy, decyzje: `PLAN.md` (D3, D10, D14, D16, D17, D18, D19).
- Stan wyjściowy: T06 na `main` (PR #13). `base: './'` jest już ustawione, więc `dist/` działa w podkatalogu `/Consol/`.
- Źródło luk: [review PR #13](https://github.com/KokkerStar/Consol/pull/13#issuecomment-8012284148), „Odstępstwa i ryzyka”.
- Wzór workflow i PWA: [Ideas](https://github.com/KokkerStar/Ideas), `deploy.yml` i `public/sw.js`. Service worker Consola różni się od wzoru; obowiązuje kontrakt niżej.
- Ikony są w repo (`public/favicon.svg`, `public/icons/`), przygotowane przez Architekta w PR z tą specyfikacją.
- Fakty, na których stoi projekt:
  - Wszystkie aplikacje pod `kokkerstar.github.io` mają wspólny `localStorage` i wspólne cache przeglądarki. Klucze `consol.*` nie kolidują z innymi, ale service worker Ideas przy swojej aktualizacji usuwa każdy cache poza własnym, więc cache Consola może zniknąć i musi się sam odbudować.
  - `localStorage` należy do adresu: `localhost` i Pages mają osobne dane. Na iPhonie [aplikacja z ekranu początkowego ma też inny zapis niż Safari](https://bugs.webkit.org/show_bug.cgi?id=181849).
  - Karta Consola bierze wynik CI ze wszystkich workflow danego commita (T06). Po T08 commity na `main` pokażą wynik publikacji, a nieudana publikacja da „CI: błąd”.
- Skille: `tdd` (service worker, `ui`), `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

1. **UI, luki z T06:** `App`, `GithubBar`.
2. **PWA:** manifest, `index.html`, `sw.js`, rejestracja w `main.tsx`.
3. **Publikacja:** `deploy.yml`, adres w `README.md`.
4. **Checki i PR:** `npm run check` zielone; gałąź `t08-pages-pwa`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

Treść testów i wskazówki: [`T08-pages-pwa.plan.md`](T08-pages-pwa.plan.md).

### Kroki Dawida

1. **Przed merge PR-a z kodem T08** (po pozytywnym review): [Settings → Pages](https://github.com/KokkerStar/Consol/settings/pages) → „Build and deployment” → **Source: GitHub Actions**. Proponowane szablony workflow pomiń. Ustawienie wcześniej niczego nie publikuje, a merge bez niego kończy publikację błędem; wtedy ustaw Source i uruchom „Deploy to GitHub Pages” ponownie w zakładce Actions.
2. Zmerguj PR i poczekaj na zielone „Deploy to GitHub Pages” w Actions.
3. **Przenieś projekty.** Pages startuje z danymi startowymi, nie z Twoimi. W dotychczasowym Consolu „Eksportuj kopię”, na Pages „Importuj kopię”. Na telefonie najpierw zainstaluj aplikację, potem importuj w zainstalowanej. Późniejsze zmiany nie synchronizują się: wybierz jedno miejsce jako główne.

## Kontrakty

### `public/manifest.webmanifest` (nowy)

```json
{
  "name": "Consol — panel kontroli projektów",
  "short_name": "Consol",
  "description": "Status, etap i następny krok każdego projektu na jednym ekranie.",
  "lang": "pl",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "background_color": "#f4f6f9",
  "theme_color": "#f4f6f9",
  "icons": [
    { "src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

### `index.html`

W `<head>` dochodzą, z adresami względnymi: `manifest` (`manifest.webmanifest`), `icon` (`favicon.svg`, `image/svg+xml`), `apple-touch-icon` (`icons/apple-touch-icon.png`), `theme-color` `#f4f6f9` i `description` o treści z manifestu. Adres skryptu zmienia się na `./src/main.tsx`.

### `public/sw.js` (nowy, zwykły JavaScript)

`const CACHE = 'consol-v1'`. „Powłoka” = `./index.html` oraz pliki `./assets/…`, do których ten HTML się odwołuje (`src` i `href`). Wszystkie odczyty idą z `CACHE` (`caches.open`), z `ignoreVary: true`.

**Zapis powłoki** z danej odpowiedzi HTML, zawsze w tej kolejności:

1. pobierz i zapisz brakujące pliki `./assets/…`;
2. zapisz HTML pod `./index.html`;
3. usuń z `CACHE` pliki `/assets/` spoza tej powłoki.

Błąd w kroku 1 przerywa zapis, więc w cache zostaje poprzednia, kompletna wersja.

| Zdarzenie | Zachowanie |
| --------- | ---------- |
| `install` | pobiera `./index.html` z `cache: 'no-cache'`, zapisuje powłokę, `skipWaiting()`; odpowiedź z błędem przerywa instalację |
| `activate` | usuwa cache z prefiksem `consol-` inne niż `CACHE`, pozostałych nie dotyka; `clients.claim()` |
| `fetch`: nawigacja do `./` lub `./index.html` | najpierw sieć; odpowiedź `ok` od razu trafia do okna, a w tle (`waitUntil`) zapisuje powłokę; brak sieci → `./index.html` z cache; błąd HTTP przechodzi bez zapisu |
| `fetch`: `GET` pliku `./assets/…` | najpierw cache; brak → sieć i zapis, gdy `ok` |
| każde inne żądanie (GitHub API, ikony, manifest, inne metody) | bez `respondWith`, obsługuje je przeglądarka |

Ścieżki liczone są względem `self.registration.scope`. Nieudany zapis do cache nigdy nie psuje odpowiedzi dla okna.

### `src/main.tsx`

Tylko gdy `import.meta.env.PROD`, po wyrenderowaniu aplikacji; każdy błąd jest ignorowany:

- `navigator.serviceWorker.register('./sw.js')` po zdarzeniu `load`, jeśli przeglądarka zna service workery;
- `navigator.storage?.persist?.()`, czyli prośba, by przeglądarka nie czyściła danych sama.

### `.github/workflows/deploy.yml` (nowy)

- Nazwa `Deploy to GitHub Pages`; `on`: `push` do `main` i `workflow_dispatch`.
- `permissions`: `contents: read` na poziomie workflow; `pages: write` i `id-token: write` tylko w jobie `deploy`.
- `concurrency`: `group: pages`, `cancel-in-progress: false`.
- Job `build` (`ubuntu-latest`): checkout i setup-node przypięte jak w `ci.yml`, `npm ci`, `npm run check`, `actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9 # v5.0.0` z `path: dist`.
- Job `deploy`: `needs: build`, `environment` `github-pages` z `url: ${{ steps.deployment.outputs.page_url }}`, krok `id: deployment` z `actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1`.

### UI, luki z T06

**1. Komunikat po odświeżeniu.** Tabela statusu z T06 dostaje nowy wiersz; pierwszy pasujący wygrywa:

| Wynik | Tekst |
| ----- | ----- |
| `stopped: 'rateLimited'` | bez zmian |
| `stopped: 'network'` | bez zmian |
| `failed > 0` i `updated === 0` | „Nie udało się odświeżyć danych z GitHuba. Pokazuję ostatnio pobrane dane.” |
| `failed > 0` | „Odświeżono dane z GitHuba. Repo z błędem: {failed}.” |
| pozostałe | „Odświeżono dane z GitHuba.” |

**2. Tekst o limicie.** `GithubBar` pokazuje „Limit zapytań GitHuba…” tylko, gdy bieżący czas jest wcześniejszy niż `blockedUntil`. Tekst znika sam w chwili końca limitu, bez kliknięcia i bez zapytania do sieci, i nie pojawia się przy starcie z limitem, który już minął. Propsy `GithubBar`, `githubService` i format cache zostają bez zmian.

**3. Fokus.** Gdy pasek GitHub znika (inne okno uszkodziło zapis albo usunęło ostatnie repo), a fokus był na jego przycisku, fokus przechodzi na `<main>`. Fokus w innym miejscu zostaje nietknięty.

## Pliki

Utwórz:

- `.github/workflows/deploy.yml`
- `public/manifest.webmanifest`, `public/sw.js`
- `src/pwa.test.ts` (manifest, `index.html`, ikony), `src/sw.test.ts` (service worker)
- `src/ui/GithubBar.test.tsx`

Zmień:

- `index.html`, `README.md` (adres aplikacji), `src/main.tsx`
- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/GithubBar.tsx`

Pozostałe pliki repo bez zmian (w tym `public/favicon.svg`, `public/icons/*`, `ci.yml`, `vite.config.ts`, `package.json`, `src/app/`, `src/domain/`, `src/storage/`, `src/github/`).

## Ograniczenia

- Bez nowych zależności, także bez `vite-plugin-pwa` i Workbox (D19).
- `consol.projects.v1`, `consol.github.v1` i format kopii bez zmian. Service worker nie dotyka danych projektów ani odpowiedzi GitHub API.
- Testy czytają pliki przez importy Vite (`?raw`, `import.meta.glob`), bo `tsconfig.app.json` nie ma typów Node. `sw.test.ts` uruchamia treść `sw.js` z podstawionymi `self`, `caches` i `fetch`.
- Istniejące testy zostają. Wyjątek: w `App.test.tsx` przypadek `notFound` jedynego repo oczekuje nowego tekstu z luki 1.
- Poza zakresem: synchronizacja urządzeń, powiadomienia push, własna domena, przycisk „Zainstaluj” i komunikat „Dostępna nowa wersja” w aplikacji, zmiany w service workerze Ideas.

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test PWA: manifest to poprawny JSON zgodny z kontraktem, a każda jego ikona istnieje w `public/`; `index.html` ma wszystkie wpisy z kontraktu i żadnego `href="/` ani `src="/`.
- [ ] Test service workera, zapis: `install` zapisuje HTML i jego pliki `assets`; nawigacja z nową wersją podmienia powłokę i usuwa stare `assets`; błąd pobrania nowego pliku `assets` zostawia poprzednią powłokę w całości.
- [ ] Test service workera, odczyt: nawigacja bez sieci → HTML z cache; `assets` z cache bez zapytania do sieci; po usunięciu całego cache wizyta z siecią go odbudowuje.
- [ ] Test service workera, granice: `activate` usuwa `consol-v0`, a zostawia `consol-v1` i `ideas-v1`; żądania do `api.github.com`, `POST` i nawigacja poza powłokę nie wywołują `respondWith`; odpowiedź 404 lub 500 nie trafia do cache.
- [ ] Test `App`, luka 1: wszystkie repo z błędem → nowy tekst; część z błędem → „Odświeżono… Repo z błędem: 1.”.
- [ ] Test `GithubBar`, luka 2 (sztuczny zegar): trwający limit → tekst widoczny i znika w chwili `blockedUntil`; limit z przeszłości → brak tekstu; nowy limit po starym → tekst wraca.
- [ ] Test `App`, luka 3: fokus na „Odśwież dane z GitHuba”, inne okno uszkadza zapis → fokus na `<main>`; to samo po usunięciu ostatniego repo; fokus na „Eksportuj kopię” zostaje.
- [ ] `npm run build`, potem `npm run preview` w Chromium (opis w raporcie): manifest bez błędów i aplikacja do zainstalowania; po jednej wizycie i przejściu w tryb offline przeładowanie pokazuje karty z zapisanymi projektami; po nowym buildzie jedno przeładowanie z siecią pokazuje nową wersję.
- [ ] `npm run dev` nie rejestruje service workera.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

Po merge (Architekt z Dawidem; do tego czasu T08 nie dostaje `done`):

- [ ] „Deploy to GitHub Pages” zielone, a `https://kokkerstar.github.io/Consol/` otwiera tablicę.
- [ ] Projekty Dawida przeniesione kopią; instalacja i start bez sieci sprawdzone na telefonie.

## Review Focus

- Service worker nigdy nie zostawia w cache HTML-a bez jego plików `assets`: skutkiem byłaby pusta strona offline.
- Consol nie usuwa cache innych aplikacji z tej samej domeny i przeżywa usunięcie własnego.
- Użytkownik z siecią dostaje nową wersję bez czyszczenia cache.
- Awaria service workera, cache lub `persist` nie blokuje startu aplikacji.
- `deploy.yml`: akcje przypięte do SHA, prawa zapisu tylko w jobie `deploy`, brak uruchamiania na `pull_request`.
- Zegar w `GithubBar` nie powoduje pętli renderów ani zapytań do GitHuba.
