# 🧮 Liczbościg — edukacyjna gra webowa (matematyka i logika)

Projekt na przedmiot **Zaawansowane aplikacje internetowe**
Akademia im. Jakuba z Paradyża w Gorzowie Wlkp.

> Single-page'owa gra edukacyjna, która w formie wyzwań na czas ćwiczy
> rachunki, ciągi liczbowe, logikę i rozwiązywanie równań. Punkty zależą od
> szybkości odpowiedzi, a seria poprawnych odpowiedzi zwiększa mnożnik.
> Postępy gracza i ranking zapisywane są po stronie serwera.

---

## ✨ Najważniejsze funkcje

- **4 kategorie zadań:** Arytmetyka, Ciągi liczbowe, Logika, Równania.
- **5 poziomów trudności** odblokowywanych progresywnie (≥70% celności).
- **Proceduralne generowanie zadań** — praktycznie nieskończona pula pytań.
- **System punktacji:** punkty bazowe + bonus za szybkość + mnożnik za serię.
- **Życia, timer i pasek serii** dające grze charakter zręcznościowy.
- **Ranking** (top wyniki) oraz **podgląd postępów** gracza.
- **Walidacja po stronie serwera** — poprawne odpowiedzi nie trafiają do przeglądarki.
- **Dźwięki** generowane przez Web Audio API (bez plików audio).

## 🛠️ Stack technologiczny

| Warstwa      | Technologia                                            |
|--------------|--------------------------------------------------------|
| Backend      | Node.js (wbudowany moduł `http`) — **bez frameworka**  |
| Persystencja | Plik JSON poprzez warstwę Repository (łatwa wymiana na SQLite/MySQL) |
| Frontend     | HTML5, CSS3, czysty JavaScript (ES6+, SPA)             |
| API          | REST / JSON                                            |
| Dźwięk       | Web Audio API                                          |

**Świadomie zrezygnowano z zewnętrznych zależności runtime**, aby projekt
uruchamiał się komendą `node server.js` — bez `npm install`, bez kompilacji
bibliotek natywnych i bez stawiania osobnej bazy danych.

## 🚀 Uruchomienie

Wymagany **Node.js 18+** (zalecane LTS 20 lub 22).

```bash
# 1. sklonuj repozytorium lub rozpakuj archiwum
cd liczboscig

# 2. uruchom serwer
node server.js
#   lub:  npm start

# 3. otwórz w przeglądarce
#    http://localhost:3000
```

Port można zmienić zmienną środowiskową, np. `PORT=8080 node server.js`.

**Szybki start (bez terminala):** zamiast komendy możesz użyć dołączonych skryptów —
`start.bat` (Windows, dwuklik) lub `./start.sh` (Linux/macOS). Sprawdzą one obecność
Node.js, uruchomią serwer i otworzą grę w przeglądarce.

## 🧪 Testy

```bash
npm test        # test integracyjny backendu (pełny przepływ rozgrywki)
```

## 📡 API (REST/JSON)

| Metoda | Endpoint                              | Opis                          |
|--------|---------------------------------------|-------------------------------|
| GET    | `/api/categories`                     | lista kategorii               |
| POST   | `/api/sessions`                       | rozpoczęcie gry               |
| POST   | `/api/sessions/:id/answer`            | odpowiedź na pytanie          |
| GET    | `/api/sessions/:id/summary`           | podsumowanie gry              |
| GET    | `/api/leaderboard?category=&limit=`   | ranking                       |
| GET    | `/api/players/:nickname/progress`     | postęp gracza                 |

## 📂 Struktura projektu

```
liczboscig/
├── server.js               # punkt wejścia: HTTP + serwer plików statycznych
├── package.json
├── test-backend.js         # test integracyjny
├── src/
│   ├── router.js           # minimalny router HTTP
│   ├── store.js            # warstwa danych (Repository, JSON)
│   ├── questions.js        # proceduralny generator zadań
│   ├── gameService.js      # logika gry, punktacja, progresja
│   └── routes/
│       └── api.js          # definicje endpointów (kontroler)
├── public/                 # frontend (serwowany statycznie)
│   ├── index.html
│   ├── css/styles.css
│   └── js/{sound,api,app}.js
├── data/                   # baza JSON (tworzona przy starcie)
└── docs/                   # dokumentacja
```

## 🧱 Zastosowane wzorce projektowe

- **Repository** — `store.js` izoluje dostęp do danych od reszty aplikacji.
- **Service layer** — `gameService.js` zawiera logikę biznesową.
- **MVC (uproszczone)** — kontroler (`routes/api.js`) ↔ serwis ↔ dane.
- **Server-authoritative** — walidacja i punktacja wyłącznie na serwerze.
- **Module pattern (IIFE)** — izolacja modułów frontendu.

## 📸 Zrzuty ekranu

> Zrzuty z działającej aplikacji umieść w `docs/screens/` i podlinkuj poniżej.

## 📄 Licencja

MIT.
