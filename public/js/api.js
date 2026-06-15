'use strict';
/*
 * api.js — cienka warstwa komunikacji z backendem (REST/JSON).
 * Każda metoda zwraca Promise z danymi lub rzuca błąd z czytelnym komunikatem.
 */
(function () {
  async function call(method, path, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    let data = null;
    try { data = await res.json(); } catch (_) { /* puste ciało */ }
    if (!res.ok) {
      throw new Error((data && data.error) || `Błąd serwera (${res.status})`);
    }
    return data;
  }

  window.Api = {
    categories: () => call('GET', '/api/categories'),
    startGame: (nickname, category, difficulty) =>
      call('POST', '/api/sessions', { nickname, category, difficulty }),
    answer: (sessionId, questionId, answer, timeMs) =>
      call('POST', `/api/sessions/${sessionId}/answer`, { questionId, answer, timeMs }),
    leaderboard: (category, limit = 10) =>
      call('GET', `/api/leaderboard?category=${encodeURIComponent(category)}&limit=${limit}`),
    progress: (nickname) =>
      call('GET', `/api/players/${encodeURIComponent(nickname)}/progress`)
  };
})();
