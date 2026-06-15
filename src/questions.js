'use strict';

/*
 * questions.js — proceduralny generator zadań.
 *
 * Każde zadanie ma postać:
 *   { id, type, prompt, choices: [string], answer: string, explain: string }
 *
 * `answer` NIE jest wysyłany do klienta — pozostaje na serwerze i służy
 * do walidacji odpowiedzi (architektura "server-authoritative", utrudnia
 * oszukiwanie przez podejrzenie odpowiedzi w przeglądarce).
 */

let counter = 0;
function nextId() {
  counter += 1;
  return 'q' + counter + '-' + Math.random().toString(36).slice(2, 8);
}

// Losowa liczba całkowita z przedziału [min, max].
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/*
 * Buduje 4 warianty odpowiedzi (1 poprawny + 3 dystraktory) wokół liczby.
 * Dystraktory są "blisko" poprawnej odpowiedzi, ale unikalne.
 */
function numericChoices(correct, spread = 5) {
  const set = new Set([correct]);
  let guard = 0;
  while (set.size < 4 && guard < 50) {
    guard++;
    let delta = randInt(1, spread) * (Math.random() < 0.5 ? -1 : 1);
    const candidate = correct + delta;
    set.add(candidate);
  }
  // Gdyby spread był za mały (mało miejsca), dosypujemy.
  let extra = 1;
  while (set.size < 4) {
    set.add(correct + spread + extra);
    extra++;
  }
  return shuffle([...set]).map(String);
}

/* ============ KATEGORIA: ARYTMETYKA ============ */
function genArithmetic(d) {
  let a, b, op, value, prompt;
  if (d === 1) {
    a = randInt(1, 20); b = randInt(1, 20);
    op = pick(['+', '-']);
    if (op === '-' && b > a) [a, b] = [b, a];
    value = op === '+' ? a + b : a - b;
    prompt = `${a} ${op} ${b} = ?`;
  } else if (d === 2) {
    a = randInt(10, 100); b = randInt(10, 100);
    op = pick(['+', '-']);
    if (op === '-' && b > a) [a, b] = [b, a];
    value = op === '+' ? a + b : a - b;
    prompt = `${a} ${op} ${b} = ?`;
  } else if (d === 3) {
    op = pick(['×', '÷']);
    if (op === '×') {
      a = randInt(2, 12); b = randInt(2, 12);
      value = a * b;
      prompt = `${a} × ${b} = ?`;
    } else {
      b = randInt(2, 12); value = randInt(2, 12);
      a = b * value; // dzielenie bez reszty
      prompt = `${a} ÷ ${b} = ?`;
    }
  } else if (d === 4) {
    a = randInt(2, 12); b = randInt(2, 12); const c = randInt(1, 50);
    value = a * b + c;
    prompt = `${a} × ${b} + ${c} = ?`;
  } else {
    a = randInt(2, 9); b = randInt(2, 9); const c = randInt(2, 9);
    value = a * (b + c);
    prompt = `${a} × (${b} + ${c}) = ?`;
  }
  const spread = Math.max(3, Math.round(Math.abs(value) * 0.15) + d);
  return {
    id: nextId(),
    type: 'arithmetic',
    prompt,
    choices: numericChoices(value, spread),
    answer: String(value),
    explain: `Wynik działania to ${value}.`
  };
}

/* ============ KATEGORIA: CIĄGI LICZBOWE ============ */
function genSequence(d) {
  const len = 5;
  let seq = [];
  let value, rule;
  const mode = d <= 2 ? 'arith' : pick(['arith', 'geom', 'quad']);

  if (mode === 'arith') {
    const start = randInt(1, 10 * d);
    const step = randInt(2, 3 + d) * (d >= 4 && Math.random() < 0.3 ? -1 : 1);
    for (let i = 0; i < len; i++) seq.push(start + step * i);
    value = start + step * len;
    rule = `Ciąg arytmetyczny, różnica = ${step}.`;
  } else if (mode === 'geom') {
    const start = randInt(1, 4);
    const ratio = randInt(2, 2 + Math.min(d, 3));
    for (let i = 0; i < len; i++) seq.push(start * Math.pow(ratio, i));
    value = start * Math.pow(ratio, len);
    rule = `Ciąg geometryczny, iloraz = ${ratio}.`;
  } else {
    // ciąg kwadratów / "+1,+2,+3..."
    let cur = randInt(1, 5);
    let inc = randInt(1, 3);
    for (let i = 0; i < len; i++) {
      seq.push(cur);
      cur += inc;
      inc += 1;
    }
    value = cur;
    rule = `Różnice między wyrazami rosną o 1.`;
  }

  const spread = Math.max(4, Math.round(Math.abs(value) * 0.2));
  return {
    id: nextId(),
    type: 'sequence',
    prompt: `Jaki jest następny wyraz ciągu?\n${seq.join(',  ')},  ?`,
    choices: numericChoices(value, spread),
    answer: String(value),
    explain: `${rule} Następny wyraz to ${value}.`
  };
}

/* ============ KATEGORIA: LOGIKA ============ */
function genLogic(d) {
  const variant = pick(['bool', 'oddone', 'parity']);

  if (variant === 'bool') {
    // Ewaluacja prostego wyrażenia logicznego.
    const p = Math.random() < 0.5;
    const q = Math.random() < 0.5;
    const r = Math.random() < 0.5;
    const T = (b) => (b ? 'PRAWDA' : 'FAŁSZ');
    let expr, value;
    if (d <= 2) {
      const op = pick(['ORAZ', 'LUB']);
      value = op === 'ORAZ' ? p && q : p || q;
      expr = `(${T(p)}) ${op} (${T(q)})`;
    } else {
      const op1 = pick(['ORAZ', 'LUB']);
      value = op1 === 'ORAZ' ? (p && q) : (p || q);
      value = value || r; // ... LUB r
      expr = `((${T(p)}) ${op1} (${T(q)})) LUB (${T(r)})`;
      if (d >= 4) {
        value = !value;
        expr = `NIE ( ${expr} )`;
      }
    }
    return {
      id: nextId(),
      type: 'logic',
      prompt: `Oblicz wartość wyrażenia logicznego:\n${expr}`,
      choices: shuffle(['PRAWDA', 'FAŁSZ']).concat([]),
      answer: value ? 'PRAWDA' : 'FAŁSZ',
      explain: `Wyrażenie ma wartość ${value ? 'PRAWDA' : 'FAŁSZ'}.`
    };
  }

  if (variant === 'parity') {
    // Liczba pasująca do reguły (np. podzielna przez k).
    const k = pick(d <= 2 ? [2, 3, 5] : [3, 4, 6, 7]);
    const correct = k * randInt(2, 9);
    const choicesSet = new Set([correct]);
    let guard = 0;
    while (choicesSet.size < 4 && guard < 50) {
      guard++;
      const cand = correct + randInt(1, k - 1) * (Math.random() < 0.5 ? -1 : 1);
      if (cand % k !== 0 && cand > 0) choicesSet.add(cand);
    }
    while (choicesSet.size < 4) choicesSet.add(correct + choicesSet.size + 1);
    return {
      id: nextId(),
      type: 'logic',
      prompt: `Która z liczb jest podzielna przez ${k}?`,
      choices: shuffle([...choicesSet]).map(String),
      answer: String(correct),
      explain: `${correct} ÷ ${k} = ${correct / k} (bez reszty).`
    };
  }

  // oddone — liczba "nie pasująca" do reszty (jedyna parzysta/nieparzysta).
  const evenBase = Math.random() < 0.5;
  const others = [];
  while (others.length < 3) {
    const n = randInt(2, 20 + d * 5);
    if ((n % 2 === 0) === evenBase) others.push(n);
  }
  let odd;
  do {
    odd = randInt(2, 20 + d * 5);
  } while ((odd % 2 === 0) === evenBase);
  const all = shuffle([...others, odd]).map(String);
  return {
    id: nextId(),
    type: 'logic',
    prompt: `Która liczba nie pasuje do pozostałych? (parzystość)`,
    choices: all,
    answer: String(odd),
    explain: `${odd} jest jedyną liczbą ${evenBase ? 'nieparzystą' : 'parzystą'} w zestawie.`
  };
}

/* ============ KATEGORIA: RÓWNANIA ============ */
function genEquation(d) {
  let prompt, x;
  if (d === 1) {
    x = randInt(1, 10);
    const a = randInt(1, 10);
    prompt = `x + ${a} = ${x + a}`;
  } else if (d === 2) {
    x = randInt(2, 10);
    const a = randInt(2, 9);
    prompt = `${a}·x = ${a * x}`;
  } else if (d === 3) {
    x = randInt(2, 12);
    const a = randInt(2, 9); const b = randInt(1, 20);
    prompt = `${a}·x + ${b} = ${a * x + b}`;
  } else if (d === 4) {
    x = randInt(2, 12);
    const a = randInt(2, 6); const b = randInt(1, 9); const c = randInt(1, 9);
    // a·x + b = c·x + (a-c)·x + b  -> dobieramy tak, by miało rozwiązanie x
    const left = a; const right = c;
    const rhsConst = (a - c) * x + b;
    prompt = `${left}·x + ${b} = ${right}·x + ${rhsConst}`;
  } else {
    x = randInt(2, 12);
    const a = randInt(2, 6); const b = randInt(1, 9);
    // a·(x + b) = wynik
    prompt = `${a}·(x + ${b}) = ${a * (x + b)}`;
  }
  return {
    id: nextId(),
    type: 'equation',
    prompt: `Rozwiąż równanie (podaj x):\n${prompt}`,
    choices: numericChoices(x, Math.max(3, d)),
    answer: String(x),
    explain: `Rozwiązaniem równania jest x = ${x}.`
  };
}

const GENERATORS = {
  arithmetic: genArithmetic,
  sequence: genSequence,
  logic: genLogic,
  equation: genEquation
};

const CATEGORIES = [
  { id: 'arithmetic', name: 'Arytmetyka', icon: '+', desc: 'Szybkie liczenie: dodawanie, odejmowanie, mnożenie, dzielenie.' },
  { id: 'sequence', name: 'Ciągi liczbowe', icon: '∿', desc: 'Odgadnij regułę i podaj następny wyraz ciągu.' },
  { id: 'logic', name: 'Logika', icon: '⊻', desc: 'Wyrażenia logiczne, podzielność, odnajdywanie wzorców.' },
  { id: 'equation', name: 'Równania', icon: 'x', desc: 'Wyznacz niewiadomą x z równania.' }
];

function listCategories() {
  return CATEGORIES;
}

function isValidCategory(id) {
  return Object.prototype.hasOwnProperty.call(GENERATORS, id);
}

/*
 * Generuje zestaw `count` zadań danej kategorii i poziomu trudności.
 */
function generateSet(category, difficulty, count) {
  const gen = GENERATORS[category];
  if (!gen) throw new Error('Nieznana kategoria: ' + category);
  const d = Math.min(5, Math.max(1, Number(difficulty) || 1));
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(gen(d));
  }
  return out;
}

module.exports = {
  listCategories,
  isValidCategory,
  generateSet,
  // eksport pomocniczy do testów
  _internal: { genArithmetic, genSequence, genLogic, genEquation, numericChoices }
};
