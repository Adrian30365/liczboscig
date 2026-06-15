@echo off
chcp 65001 >nul
title Liczboscig
REM ============================================================
REM  Liczboscig - skrypt startowy dla Windows
REM  Sprawdza Node.js, uruchamia serwer i otwiera przegladarke.
REM ============================================================

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [BLAD] Nie znaleziono Node.js.
  echo   Zainstaluj Node.js 18+ ze strony https://nodejs.org i uruchom ponownie.
  echo.
  pause
  exit /b 1
)

echo.
echo   Uruchamiam Liczboscig...
echo   Adres gry: http://localhost:3000
echo   Zatrzymanie: zamknij to okno lub nacisnij Ctrl + C
echo.

REM otwarcie przegladarki po 2 sekundach (gdy serwer wstanie)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"

node server.js
pause
