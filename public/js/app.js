'use strict';
/*
 * app.js — główny kontroler aplikacji (po stronie przeglądarki).
 * Zarządza stanem, przełączaniem widoków oraz pętlą rozgrywki.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const TIMER_TICK_MS = 100;
  const CIRC = 2 * Math.PI * 27; // obwód pierścienia czasu (r=27)

  // ----- stan aplikacji -----
  const state = {
    categories: [],
    selectedCategory: null,
    selectedDifficulty: 1,
    progress: null,         // postęp aktualnego gracza (odblokowane poziomy)
    session: null,          // dane bieżącej gry
    question: null,         // bieżące pytanie
    timeLimit: 15,
    remaining: 15,
    timerId: null,
    qStartedAt: 0,
    answering: false,
    lbFilter: 'all'
  };

  /* ================= NAWIGACJA / WIDOKI ================= */
  function showView(name) {
    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('is-visible', v.dataset.view === name);
    });
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.view === name);
    });
    if (name === 'leaderboard') loadLeaderboard();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ================= HOME ================= */
  async function initHome() {
    try {
      const data = await Api.categories();
      state.categories = data.categories;
      renderCategories();
      renderLevels();
    } catch (e) {
      $('homeMsg').textContent = 'Nie udało się pobrać kategorii: ' + e.message;
    }
  }

  function renderCategories() {
    const grid = $('catGrid');
    grid.innerHTML = '';
    state.categories.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = 'cat-card';
      btn.type = 'button';
      btn.dataset.cat = c.id;
      btn.innerHTML =
        `<span class="cat-glyph">${c.icon}</span>` +
        `<span><p class="cat-name">${c.name}</p><p class="cat-desc">${c.desc}</p></span>`;
      btn.addEventListener('click', () => selectCategory(c.id));
      grid.appendChild(btn);
    });
  }

  async function selectCategory(id) {
    state.selectedCategory = id;
    document.querySelectorAll('.cat-card').forEach((el) => {
      el.classList.toggle('is-selected', el.dataset.cat === id);
    });
    Sound.click();
    await refreshProgress();
    renderLevels();
    $('startBtn').disabled = false;
  }

  async function refreshProgress() {
    const nick = currentNickname();
    try {
      state.progress = await Api.progress(nick);
    } catch (_) {
      state.progress = { unlockedLevel: {} };
    }
  }

  function unlockedFor(cat) {
    if (!state.progress || !cat) return 1;
    return state.progress.unlockedLevel[cat] || 1;
  }

  function renderLevels() {
    const row = $('levelRow');
    row.innerHTML = '';
    const unlocked = unlockedFor(state.selectedCategory);
    if (state.selectedDifficulty > unlocked) state.selectedDifficulty = unlocked;
    for (let d = 1; d <= 5; d++) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'level-pill';
      pill.textContent = d;
      const locked = d > unlocked;
      pill.disabled = locked;
      if (locked) pill.innerHTML = `${d}<span class="lock">🔒</span>`;
      if (d === state.selectedDifficulty) pill.classList.add('is-selected');
      pill.addEventListener('click', () => {
        if (locked) return;
        state.selectedDifficulty = d;
        Sound.click();
        renderLevels();
      });
      row.appendChild(pill);
    }
    $('levelHint').textContent = state.selectedCategory
      ? `(odblokowane: 1–${unlocked})`
      : '(wybierz kategorię)';
  }

  function currentNickname() {
    const v = $('nickname').value.trim();
    return v || 'Gracz';
  }

  /* ================= START GRY ================= */
  async function startGame() {
    if (!state.selectedCategory) return;
    $('homeMsg').textContent = '';
    try {
      const data = await Api.startGame(currentNickname(), state.selectedCategory, state.selectedDifficulty);
      state.session = data;
      state.timeLimit = data.timeLimitSec;
      state.question = data.question;
      initHud();
      showView('play');
      renderQuestion();
    } catch (e) {
      $('homeMsg').textContent = e.message;
    }
  }

  function initHud() {
    setScore(0);
    setLives(state.session.lives);
    setStreak(0, 1);
    $('qCounter').textContent = `1 / ${state.session.totalQuestions}`;
  }

  function setScore(v) { $('hudScore').textContent = v; }

  function setLives(n) {
    const max = 3;
    let html = '';
    for (let i = 0; i < max; i++) {
      html += `<span class="${i < n ? 'heart-full' : 'heart-empty'}">●</span>`;
    }
    $('hudLives').innerHTML = html;
  }

  function setStreak(streak, multiplier) {
    const fill = $('streakFill');
    const pct = Math.min(100, (streak / 12) * 100);
    fill.style.width = pct + '%';
    $('streakLabel').textContent = `Seria ${streak} · mnożnik ×${multiplier}`;
    $('streakMeter').classList.toggle('is-hot', multiplier >= 1.5);
  }

  /* ================= PĘTLA PYTAŃ ================= */
  function renderQuestion() {
    const q = state.question;
    const typeNames = { arithmetic: 'Arytmetyka', sequence: 'Ciąg liczbowy', logic: 'Logika', equation: 'Równanie' };
    $('qType').textContent = typeNames[q.type] || 'Zadanie';
    $('qPrompt').textContent = q.prompt;
    $('qCounter').textContent = `${q.index + 1} / ${state.session.totalQuestions}`;
    $('feedback').textContent = '';
    $('feedback').className = 'feedback';

    const wrap = $('choices');
    wrap.innerHTML = '';
    q.choices.forEach((choice) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.textContent = choice;
      b.addEventListener('click', () => submitAnswer(choice, b));
      wrap.appendChild(b);
    });

    const card = $('qcard');
    card.classList.remove('snap');
    void card.offsetWidth; // restart animacji
    card.classList.add('snap');

    state.answering = false;
    startTimer();
  }

  function startTimer() {
    stopTimer();
    state.remaining = state.timeLimit;
    state.qStartedAt = Date.now();
    updateTimerUi();
    state.timerId = setInterval(() => {
      state.remaining -= TIMER_TICK_MS / 1000;
      if (state.remaining <= 3 && state.remaining > 0) Sound.tick();
      if (state.remaining <= 0) {
        state.remaining = 0;
        updateTimerUi();
        stopTimer();
        submitAnswer(null, null); // czas minął
        return;
      }
      updateTimerUi();
    }, TIMER_TICK_MS);
  }

  function stopTimer() {
    if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
  }

  function updateTimerUi() {
    const frac = Math.max(0, state.remaining / state.timeLimit);
    const arc = $('timerArc');
    arc.style.strokeDashoffset = String(CIRC * (1 - frac));
    arc.classList.toggle('is-low', state.remaining <= 3);
    $('timerCount').textContent = Math.ceil(state.remaining);
  }

  async function submitAnswer(choice, btnEl) {
    if (state.answering) return;
    state.answering = true;
    stopTimer();
    const timeMs = Date.now() - state.qStartedAt;

    // zablokuj przyciski
    document.querySelectorAll('.choice').forEach((b) => (b.disabled = true));

    let res;
    try {
      res = await Api.answer(state.session.sessionId, state.question.id, choice, timeMs);
    } catch (e) {
      $('feedback').textContent = e.message;
      $('feedback').className = 'feedback no';
      return;
    }

    // podświetlenie wyników
    document.querySelectorAll('.choice').forEach((b) => {
      if (b.textContent === String(res.correctAnswer)) b.classList.add('correct');
      else if (btnEl && b === btnEl) b.classList.add('wrong');
      else b.classList.add('dimmed');
    });

    const fb = $('feedback');
    if (res.correct) {
      Sound.correct();
      fb.textContent = `Dobrze! +${res.pointsAwarded} pkt`;
      fb.className = 'feedback ok';
    } else {
      Sound.wrong();
      $('qcard').classList.add('shake');
      setTimeout(() => $('qcard').classList.remove('shake'), 420);
      fb.textContent = res.timedOut ? `Czas minął. ${res.explain}` : `Niestety. ${res.explain}`;
      fb.className = 'feedback no';
    }

    animateScore(Number($('hudScore').textContent), res.score);
    setLives(res.lives);
    setStreak(res.streak, res.multiplier);

    setTimeout(() => {
      if (res.finished) {
        Sound.finish();
        showResult(res.summary);
      } else {
        state.question = res.nextQuestion;
        renderQuestion();
      }
    }, 1150);
  }

  function animateScore(from, to) {
    const el = $('hudScore');
    const steps = 14;
    let i = 0;
    const inc = (to - from) / steps;
    const t = setInterval(() => {
      i++;
      el.textContent = Math.round(from + inc * i);
      if (i >= steps) { el.textContent = to; clearInterval(t); }
    }, 24);
  }

  /* ================= WYNIK ================= */
  function showResult(summary) {
    $('resultReason').textContent = summary.ranOutOfLives ? 'Koniec — zabrakło żyć' : 'Koniec gry';
    $('resultScore').textContent = summary.score;
    $('rsAccuracy').textContent = summary.accuracy + '%';
    $('rsCorrect').textContent = `${summary.correct}/${summary.total}`;
    $('rsStreak').textContent = summary.maxStreak;
    $('bestFlag').hidden = !summary.isNewBest;

    const banner = $('unlockBanner');
    if (summary.unlockedNextLevel) {
      banner.hidden = false;
      $('unlockText').textContent = `Odblokowano poziom ${summary.nextLevel}!`;
    } else {
      banner.hidden = true;
    }
    showView('result');
  }

  /* ================= RANKING ================= */
  async function loadLeaderboard() {
    renderLbFilters();
    try {
      const data = await Api.leaderboard(state.lbFilter, 20);
      renderLeaderboard(data.leaderboard);
    } catch (e) {
      $('lbBody').innerHTML = '';
      $('lbEmpty').hidden = false;
      $('lbEmpty').textContent = 'Błąd wczytywania rankingu: ' + e.message;
    }
  }

  function renderLbFilters() {
    const row = $('lbFilter');
    row.innerHTML = '';
    const opts = [{ id: 'all', name: 'Wszystkie' }].concat(state.categories);
    opts.forEach((o) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'filter-chip' + (state.lbFilter === o.id ? ' is-active' : '');
      chip.textContent = o.name;
      chip.addEventListener('click', () => { state.lbFilter = o.id; loadLeaderboard(); });
      row.appendChild(chip);
    });
  }

  function renderLeaderboard(rows) {
    const body = $('lbBody');
    const catName = (id) => {
      const c = state.categories.find((x) => x.id === id);
      return c ? c.name : id;
    };
    body.innerHTML = '';
    if (!rows.length) { $('lbEmpty').hidden = false; $('lbEmpty').textContent = 'Brak wyników — rozegraj pierwszą grę, żeby trafić do rankingu.'; return; }
    $('lbEmpty').hidden = true;
    rows.forEach((r, i) => {
      const tr = document.createElement('tr');
      const medal = i < 3 ? `<span class="rank-medal rank-${i + 1}">${i + 1}</span>` : (i + 1);
      tr.innerHTML =
        `<td>${medal}</td>` +
        `<td>${escapeHtml(r.nickname)}</td>` +
        `<td>${catName(r.category)}</td>` +
        `<td>${r.difficulty}</td>` +
        `<td class="num">${r.score}</td>` +
        `<td class="num">${r.accuracy}%</td>`;
      body.appendChild(tr);
    });
  }

  /* ================= POSTĘP ================= */
  async function loadProgress() {
    const nick = $('progNick').value.trim();
    if (!nick) return;
    try {
      const p = await Api.progress(nick);
      if (!p.gamesPlayed) {
        $('progSummary').hidden = true;
        $('progCats').innerHTML = '';
        $('progEmpty').hidden = false;
        return;
      }
      $('progEmpty').hidden = true;
      $('progSummary').hidden = false;
      $('pgGames').textContent = p.gamesPlayed;
      $('pgTotal').textContent = p.totalScore;
      renderProgCats(p);
    } catch (e) {
      $('progEmpty').hidden = false;
      $('progEmpty').textContent = 'Błąd: ' + e.message;
    }
  }

  function renderProgCats(p) {
    const wrap = $('progCats');
    wrap.innerHTML = '';
    state.categories.forEach((c) => {
      const best = p.bestByCategory[c.id] || 0;
      const unlocked = p.unlockedLevel[c.id] || 1;
      let dots = '';
      for (let d = 1; d <= 5; d++) dots += `<span class="lvl-dot ${d <= unlocked ? 'on' : ''}"></span>`;
      const card = document.createElement('div');
      card.className = 'prog-card';
      card.innerHTML =
        `<h3>${c.icon} ${c.name}</h3>` +
        `<div class="prog-row"><span>Najlepszy wynik</span><b>${best}</b></div>` +
        `<div class="prog-row"><span>Odblokowane poziomy</span><span class="lvl-dots">${dots}</span></div>`;
      wrap.appendChild(card);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ================= ZDARZENIA ================= */
  function bind() {
    document.querySelectorAll('[data-view]').forEach((el) => {
      if (el.classList.contains('view')) return;
      el.addEventListener('click', (e) => {
        if (el.tagName === 'A') e.preventDefault();
        showView(el.dataset.view);
      });
    });
    $('startBtn').addEventListener('click', startGame);
    $('playAgainBtn').addEventListener('click', startGame);
    $('nickname').addEventListener('change', async () => { await refreshProgress(); renderLevels(); });
    $('progLoad').addEventListener('click', loadProgress);
    $('progNick').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadProgress(); });

    const st = $('soundToggle');
    st.addEventListener('click', () => {
      const on = !Sound.isEnabled();
      Sound.setEnabled(on);
      st.classList.toggle('is-muted', !on);
      st.textContent = on ? '♪' : '♪̸';
      if (on) Sound.click();
    });
  }

  // start
  bind();
  initHome();
})();
