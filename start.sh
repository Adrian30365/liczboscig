#!/usr/bin/env bash
# ============================================================
#  Liczbościg — skrypt startowy dla Linux / macOS
#  Sprawdza Node.js, uruchamia serwer i otwiera przeglądarkę.
# ============================================================

cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "  [BŁĄD] Nie znaleziono Node.js."
  echo "  Zainstaluj Node.js 18+ ze strony https://nodejs.org i uruchom ponownie."
  echo ""
  exit 1
fi

echo ""
echo "  Uruchamiam Liczbościg..."
echo "  Adres gry: http://localhost:3000"
echo "  Zatrzymanie: Ctrl + C"
echo ""

# otwarcie przeglądarki po 2 sekundach (gdy serwer wstanie)
(
  sleep 2
  if command -v xdg-open >/dev/null 2>&1; then xdg-open http://localhost:3000
  elif command -v open >/dev/null 2>&1; then open http://localhost:3000
  fi
) >/dev/null 2>&1 &

exec node server.js
