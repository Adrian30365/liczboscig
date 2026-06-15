'use strict';

/*
 * store.js — warstwa persystencji danych (wzorzec Repository).
 *
 * Dane przechowywane są w pojedynczym pliku JSON (data/db.json).
 * Cała aplikacja korzysta WYŁĄCZNIE z interfejsu tego modułu, więc
 * wymiana magazynu na SQLite / MySQL sprowadza się do przepisania
 * tego jednego pliku — reszta kodu pozostaje bez zmian.
 *
 * Świadomie nie używamy zewnętrznej bazy danych, aby projekt
 * uruchamiał się komendą `node server.js` bez instalacji zależności.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// Domyślny, pusty kształt bazy danych.
const EMPTY_DB = {
  players: {},   // nickname -> { nickname, bestByCategory:{}, unlockedLevel:{}, gamesPlayed, totalScore }
  scores: [],    // [{ nickname, category, difficulty, score, accuracy, playedAt }]
  meta: { createdAt: null }
};

let cache = null; // wczytana baza trzymana w pamięci (write-through)

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function load() {
  if (cache) return cache;
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      cache = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } catch (err) {
      // Uszkodzony plik — tworzymy kopię zapasową i startujemy od nowa.
      const backup = DB_FILE + '.corrupt-' + Date.now();
      fs.renameSync(DB_FILE, backup);
      cache = structuredClone(EMPTY_DB);
      cache.meta.createdAt = new Date().toISOString();
      persist();
    }
  } else {
    cache = structuredClone(EMPTY_DB);
    cache.meta.createdAt = new Date().toISOString();
    persist();
  }
  return cache;
}

function persist() {
  ensureDir();
  // Zapis atomowy: najpierw plik tymczasowy, potem podmiana nazwy.
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

/* ---------- Repozytorium graczy ---------- */

function getPlayer(nickname) {
  const db = load();
  return db.players[nickname] || null;
}

function getOrCreatePlayer(nickname) {
  const db = load();
  if (!db.players[nickname]) {
    db.players[nickname] = {
      nickname,
      bestByCategory: {},   // category -> najlepszy wynik
      unlockedLevel: {},    // category -> najwyższy odblokowany poziom (1..5)
      gamesPlayed: 0,
      totalScore: 0,
      createdAt: new Date().toISOString()
    };
    persist();
  }
  return db.players[nickname];
}

function savePlayer(player) {
  const db = load();
  db.players[player.nickname] = player;
  persist();
  return player;
}

/* ---------- Repozytorium wyników ---------- */

function addScore(entry) {
  const db = load();
  db.scores.push(entry);
  // Trzymamy maksymalnie 1000 ostatnich wyników, by plik nie puchł.
  if (db.scores.length > 1000) {
    db.scores = db.scores.slice(-1000);
  }
  persist();
  return entry;
}

function getLeaderboard(category, limit = 10) {
  const db = load();
  let rows = db.scores;
  if (category && category !== 'all') {
    rows = rows.filter((r) => r.category === category);
  }
  return rows
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/* ---------- Narzędzia pomocnicze (testy / reset) ---------- */

function resetAll() {
  cache = structuredClone(EMPTY_DB);
  cache.meta.createdAt = new Date().toISOString();
  persist();
}

module.exports = {
  getPlayer,
  getOrCreatePlayer,
  savePlayer,
  addScore,
  getLeaderboard,
  resetAll,
  DB_FILE
};
