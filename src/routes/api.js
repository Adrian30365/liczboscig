'use strict';

/*
 * routes/api.js — warstwa kontrolera. Mapuje endpointy REST API
 * na metody warstwy serwisowej (gameService).
 *
 * Endpointy:
 *   GET  /api/health                       — status serwera
 *   GET  /api/categories                   — lista kategorii
 *   POST /api/sessions                     — rozpoczęcie gry
 *   POST /api/sessions/:id/answer          — odpowiedź na pytanie
 *   GET  /api/sessions/:id/summary         — podsumowanie gry
 *   GET  /api/leaderboard?category=&limit= — ranking wyników
 *   GET  /api/players/:nickname/progress   — postęp gracza
 */

const game = require('../gameService');

function register(router) {
  router.get('/api/health', () => ({ status: 'ok', time: new Date().toISOString() }));

  router.get('/api/categories', () => ({ categories: game.getCategories() }));

  router.post('/api/sessions', ({ body }) => {
    const { nickname, category, difficulty } = body || {};
    return game.createSession({ nickname, category, difficulty });
  });

  router.post('/api/sessions/:id/answer', ({ params, body }) => {
    return game.answer(params.id, body || {});
  });

  router.get('/api/sessions/:id/summary', ({ params }) => {
    return game.getSummary(params.id);
  });

  router.get('/api/leaderboard', ({ query }) => {
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
    return { leaderboard: game.getLeaderboard(query.category || 'all', limit) };
  });

  router.get('/api/players/:nickname/progress', ({ params }) => {
    return game.getProgress(params.nickname);
  });

  return router;
}

module.exports = { register };
