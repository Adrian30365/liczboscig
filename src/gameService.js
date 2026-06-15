'use strict';

/*
 * gameService.js — warstwa logiki biznesowej gry (Service layer).
 *
 * Sesje rozgrywki trzymane są w pamięci procesu (Map). Każda sesja
 * zawiera wygenerowane zadania wraz z poprawnymi odpowiedziami, których
 * nigdy nie wysyłamy do klienta. Walidacja odpowiedzi i naliczanie
 * punktów odbywa się WYŁĄCZNIE po stronie serwera.
 */

const crypto = require('crypto');
const questions = require('./questions');
const store = require('./store');

const QUESTIONS_PER_GAME = 10;
const STARTING_LIVES = 3;
const TIME_LIMIT_SEC = 15;          // limit czasu na pytanie (po stronie klienta)
const UNLOCK_ACCURACY = 0.7;        // próg celności do odblokowania kolejnego poziomu

const sessions = new Map();

function newSessionId() {
  return crypto.randomBytes(9).toString('hex');
}

function sanitizeNickname(raw) {
  let n = (raw == null ? '' : String(raw)).trim();
  if (!n) n = 'Gracz';
  n = n.replace(/[<>]/g, '');     // prosta sanityzacja
  return n.slice(0, 20);
}

/*
 * Zwraca zadanie "publiczne" — bez poprawnej odpowiedzi i wyjaśnienia.
 */
function publicQuestion(q, index) {
  return {
    index,
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    choices: q.choices
  };
}

function createSession({ nickname, category, difficulty }) {
  if (!questions.isValidCategory(category)) {
    const err = new Error('Nieznana kategoria.');
    err.status = 400;
    throw err;
  }
  const nick = sanitizeNickname(nickname);
  const player = store.getOrCreatePlayer(nick);
  const d = Math.min(5, Math.max(1, Number(difficulty) || 1));

  // Nie pozwalamy zagrać na poziomie, który nie został odblokowany.
  const unlocked = player.unlockedLevel[category] || 1;
  if (d > unlocked) {
    const err = new Error(`Poziom ${d} nie jest jeszcze odblokowany (max ${unlocked}).`);
    err.status = 403;
    throw err;
  }

  const items = questions.generateSet(category, d, QUESTIONS_PER_GAME);
  const id = newSessionId();
  const session = {
    id,
    nickname: nick,
    category,
    difficulty: d,
    items,
    index: 0,
    score: 0,
    streak: 0,
    maxStreak: 0,
    lives: STARTING_LIVES,
    correct: 0,
    answered: 0,
    finished: false,
    startedAt: Date.now()
  };
  sessions.set(id, session);

  return {
    sessionId: id,
    nickname: nick,
    category,
    difficulty: d,
    totalQuestions: items.length,
    lives: session.lives,
    timeLimitSec: TIME_LIMIT_SEC,
    question: publicQuestion(items[0], 0)
  };
}

function computePoints(difficulty, timeMs, streak) {
  const base = 50 + difficulty * 10;
  const t = Math.max(0, Math.min(TIME_LIMIT_SEC, (timeMs || 0) / 1000));
  const speedFactor = (TIME_LIMIT_SEC - t) / TIME_LIMIT_SEC; // 1 = błyskawicznie, 0 = na styk
  const speedBonus = Math.round(base * 0.5 * speedFactor);
  const multiplier = Math.min(3, 1 + Math.floor(streak / 3) * 0.25);
  return Math.round((base + speedBonus) * multiplier);
}

function answer(sessionId, { questionId, answer: given, timeMs }) {
  const s = sessions.get(sessionId);
  if (!s) {
    const err = new Error('Sesja nie istnieje lub wygasła.');
    err.status = 404;
    throw err;
  }
  if (s.finished) {
    const err = new Error('Gra została już zakończona.');
    err.status = 409;
    throw err;
  }
  const current = s.items[s.index];
  if (!current || current.id !== questionId) {
    const err = new Error('Niezgodność pytania — odśwież grę.');
    err.status = 409;
    throw err;
  }

  const timedOut = given == null || given === '';
  const isCorrect = !timedOut && String(given) === String(current.answer);

  let pointsAwarded = 0;
  if (isCorrect) {
    s.streak += 1;
    s.maxStreak = Math.max(s.maxStreak, s.streak);
    pointsAwarded = computePoints(s.difficulty, timeMs, s.streak - 1);
    s.score += pointsAwarded;
    s.correct += 1;
  } else {
    s.streak = 0;
    s.lives -= 1;
  }
  s.answered += 1;
  s.index += 1;

  const outOfLives = s.lives <= 0;
  const noMoreQuestions = s.index >= s.items.length;
  const finished = outOfLives || noMoreQuestions;

  const result = {
    correct: isCorrect,
    timedOut,
    correctAnswer: current.answer,
    explain: current.explain,
    pointsAwarded,
    score: s.score,
    streak: s.streak,
    multiplier: Math.min(3, 1 + Math.floor(Math.max(0, s.streak - 1) / 3) * 0.25),
    lives: s.lives,
    finished
  };

  if (finished) {
    result.summary = finalize(s, outOfLives);
  } else {
    result.nextQuestion = publicQuestion(s.items[s.index], s.index);
  }
  return result;
}

function finalize(s, ranOutOfLives) {
  if (!s._summary) {
    s.finished = true;
    const accuracy = s.answered > 0 ? s.correct / s.answered : 0;

    const player = store.getOrCreatePlayer(s.nickname);
    player.gamesPlayed += 1;
    player.totalScore += s.score;
    const prevBest = player.bestByCategory[s.category] || 0;
    const isNewBest = s.score > prevBest;
    if (isNewBest) player.bestByCategory[s.category] = s.score;

    // Odblokowanie kolejnego poziomu po osiągnięciu progu celności.
    let unlockedNew = false;
    const currentUnlocked = player.unlockedLevel[s.category] || 1;
    if (
      accuracy >= UNLOCK_ACCURACY &&
      s.difficulty >= currentUnlocked &&
      s.difficulty < 5
    ) {
      player.unlockedLevel[s.category] = s.difficulty + 1;
      unlockedNew = true;
    } else if (!player.unlockedLevel[s.category]) {
      player.unlockedLevel[s.category] = 1;
    }
    store.savePlayer(player);

    store.addScore({
      nickname: s.nickname,
      category: s.category,
      difficulty: s.difficulty,
      score: s.score,
      accuracy: Math.round(accuracy * 100),
      playedAt: new Date().toISOString()
    });

    s._summary = {
      nickname: s.nickname,
      category: s.category,
      difficulty: s.difficulty,
      score: s.score,
      correct: s.correct,
      answered: s.answered,
      total: s.items.length,
      accuracy: Math.round(accuracy * 100),
      maxStreak: s.maxStreak,
      ranOutOfLives: !!ranOutOfLives,
      isNewBest,
      unlockedNextLevel: unlockedNew,
      nextLevel: unlockedNew ? s.difficulty + 1 : null
    };

    // Sprzątanie sesji po krótkim czasie (zwolnienie pamięci).
    setTimeout(() => sessions.delete(s.id), 60 * 1000).unref?.();
  }
  return s._summary;
}

function getSummary(sessionId) {
  const s = sessions.get(sessionId);
  if (!s) {
    const err = new Error('Sesja nie istnieje lub wygasła.');
    err.status = 404;
    throw err;
  }
  if (!s._summary) {
    const err = new Error('Gra nie została jeszcze zakończona.');
    err.status = 409;
    throw err;
  }
  return s._summary;
}

function getCategories() {
  return questions.listCategories();
}

function getProgress(nickname) {
  const nick = sanitizeNickname(nickname);
  const player = store.getPlayer(nick);
  if (!player) {
    return {
      nickname: nick,
      gamesPlayed: 0,
      totalScore: 0,
      bestByCategory: {},
      unlockedLevel: {}
    };
  }
  return {
    nickname: player.nickname,
    gamesPlayed: player.gamesPlayed,
    totalScore: player.totalScore,
    bestByCategory: player.bestByCategory,
    unlockedLevel: player.unlockedLevel
  };
}

function getLeaderboard(category, limit) {
  return store.getLeaderboard(category, limit);
}

module.exports = {
  createSession,
  answer,
  getSummary,
  getCategories,
  getProgress,
  getLeaderboard,
  // stałe pomocnicze
  QUESTIONS_PER_GAME,
  STARTING_LIVES,
  TIME_LIMIT_SEC,
  // do testów
  _internal: { computePoints, sanitizeNickname, sessions }
};
