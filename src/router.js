'use strict';

/*
 * router.js — minimalny router HTTP zbudowany na wbudowanym module `http`.
 *
 * Świadoma rezygnacja z frameworka (np. Express) pozwala uruchomić projekt
 * bez `npm install`. Router obsługuje:
 *   - dopasowanie metody i ścieżki ze zmiennymi (np. /api/players/:nickname)
 *   - parsowanie ciała żądania w formacie JSON
 *   - jednolite wysyłanie odpowiedzi JSON i obsługę błędów
 */

const { URL } = require('url');

class Router {
  constructor() {
    this.routes = [];
  }

  add(method, pattern, handler) {
    // Zamiana wzorca "/api/players/:nickname" na wyrażenie regularne.
    const keys = [];
    const regexStr = pattern
      .replace(/\/+$/, '')
      .replace(/:[^/]+/g, (m) => {
        keys.push(m.slice(1));
        return '([^/]+)';
      });
    const regex = new RegExp('^' + (regexStr || '/') + '/?$');
    this.routes.push({ method, regex, keys, handler });
    return this;
  }

  get(p, h) { return this.add('GET', p, h); }
  post(p, h) { return this.add('POST', p, h); }

  async handle(req, res) {
    const parsed = new URL(req.url, 'http://localhost');
    const pathname = parsed.pathname;

    for (const route of this.routes) {
      if (route.method !== req.method) continue;
      const match = route.regex.exec(pathname);
      if (!match) continue;

      const params = {};
      route.keys.forEach((k, i) => {
        params[k] = decodeURIComponent(match[i + 1]);
      });
      const query = Object.fromEntries(parsed.searchParams.entries());

      try {
        const body = await readJsonBody(req);
        const ctx = { req, res, params, query, body };
        const result = await route.handler(ctx);
        if (result !== undefined && !res.writableEnded) {
          sendJson(res, 200, result);
        }
      } catch (err) {
        const status = err.status || 500;
        if (status >= 500) console.error('Błąd serwera:', err);
        sendJson(res, status, { error: err.message || 'Błąd serwera' });
      }
      return true;
    }
    return false; // brak dopasowania — obsłuży serwer plików statycznych
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    if (req.method === 'GET' || req.method === 'HEAD') return resolve(null);
    let data = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) { // ochrona przed zbyt dużym żądaniem (1 MB)
        tooBig = true;
        req.destroy();
      }
    });
    req.on('end', () => {
      if (tooBig) return reject(Object.assign(new Error('Żądanie zbyt duże.'), { status: 413 }));
      if (!data) return resolve(null);
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(Object.assign(new Error('Nieprawidłowy JSON.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

module.exports = { Router, sendJson };
