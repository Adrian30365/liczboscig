'use strict';
// Test integracyjny: uruchamia serwer i przechodzi pełną rozgrywkę przez HTTP.
const http = require('http');
const store = require('./src/store');
store.resetAll(); // czysty stan na potrzeby testu
process.env.PORT = '3999';
const server = require('./server');

function req(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request(
      { host: 'localhost', port: 3999, path, method,
        headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => resolve({ status: res.statusCode, json: buf ? JSON.parse(buf) : null }));
      }
    );
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  let pass = 0, fail = 0;
  const check = (cond, msg) => { if (cond) { pass++; } else { fail++; console.log('  ✗ FAIL:', msg); } };

  await new Promise((r) => server.on('listening', r));

  // 1. health
  let res = await req('GET', '/api/health');
  check(res.status === 200 && res.json.status === 'ok', 'health zwraca ok');

  // 2. categories
  res = await req('GET', '/api/categories');
  check(res.json.categories.length === 4, 'są 4 kategorie');

  // 3. start gry
  res = await req('POST', '/api/sessions', { nickname: 'Tester', category: 'arithmetic', difficulty: 1 });
  check(res.status === 200, 'sesja utworzona');
  check(res.json.question && res.json.question.choices.length >= 2, 'pierwsze pytanie ma warianty');
  check(res.json.question.answer === undefined, 'pytanie NIE zawiera poprawnej odpowiedzi (bezpieczeństwo)');
  const sid = res.json.sessionId;

  // 4. blokada nieodblokowanego poziomu
  res = await req('POST', '/api/sessions', { nickname: 'Tester', category: 'arithmetic', difficulty: 3 });
  check(res.status === 403, 'poziom 3 zablokowany dla nowego gracza');

  // 5. pełna rozgrywka — odpowiadamy poprawnie na wszystkie pytania.
  // Aby znać poprawną odpowiedź w teście, korzystamy z faktu, że odpowiedź
  // walidowana jest po stronie serwera. Test "celuje" we wszystkie warianty,
  // dopóki serwer nie potwierdzi poprawności.
  res = await req('POST', '/api/sessions', { nickname: 'Solver', category: 'arithmetic', difficulty: 1 });
  let session = res.json;
  const sid2 = session.sessionId;
  let q = session.question;
  let finished = false, lastScore = 0, summary = null, correctAnswers = 0;

  while (!finished) {
    // spróbuj kolejno wariantów aż trafisz (symulacja "idealnego gracza")
    let answered = false;
    for (const choice of q.choices) {
      res = await req('POST', `/api/sessions/${sid2}/answer`, { questionId: q.id, answer: choice, timeMs: 1200 });
      if (res.status !== 200) { console.log('  odpowiedź err', res.json); break; }
      const r = res.json;
      if (r.correct) {
        answered = true; correctAnswers++; lastScore = r.score;
        check(r.pointsAwarded > 0, 'poprawna odpowiedź daje punkty');
        if (r.finished) { finished = true; summary = r.summary; }
        else { q = r.nextQuestion; }
        break;
      } else {
        // zła odpowiedź = strata życia; przy "idealnym graczu" nie powinno się zdarzyć,
        // ale gdy warianty wyczerpiemy, kończymy.
        if (r.finished) { finished = true; summary = r.summary; answered = true; break; }
        q = r.nextQuestion;
        answered = true;
        break;
      }
    }
    if (!answered) break;
  }

  check(summary !== null, 'gra zwróciła podsumowanie');
  check(summary.score === lastScore, 'wynik w podsumowaniu zgodny z ostatnim');
  check(summary.unlockedNextLevel === true || summary.accuracy < 70, 'odblokowanie poziomu działa wg progu celności');
  console.log('  → podsumowanie:', JSON.stringify({ score: summary.score, accuracy: summary.accuracy, unlocked: summary.unlockedNextLevel, maxStreak: summary.maxStreak }));

  // 6. ranking
  res = await req('GET', '/api/leaderboard?category=arithmetic');
  check(res.json.leaderboard.length >= 1, 'ranking zawiera wynik');

  // 7. postęp gracza
  res = await req('GET', '/api/players/Solver/progress');
  check(res.json.gamesPlayed >= 1, 'postęp gracza zapisany');
  check((res.json.unlockedLevel.arithmetic || 1) >= 1, 'poziom gracza zapisany');

  console.log(`\n  WYNIK TESTÓW: ${pass} OK, ${fail} błędów\n`);
  server.close();
  process.exit(fail === 0 ? 0 : 1);
})();
