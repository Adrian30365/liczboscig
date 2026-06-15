'use strict';

/*
 * server.js — punkt wejścia aplikacji.
 *
 * Uruchamia serwer HTTP, który:
 *   1. obsługuje API pod /api/... (router + kontroler),
 *   2. serwuje pliki statyczne frontendu z katalogu /public.
 *
 * Uruchomienie:  node server.js
 * Domyślny port: 3000 (można nadpisać zmienną środowiskową PORT).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const { Router } = require('./src/router');
const api = require('./src/routes/api');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const router = new Router();
api.register(router);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
};

function serveStatic(req, res) {
  const parsed = new URL(req.url, 'http://localhost');
  let pathname = decodeURIComponent(parsed.pathname);
  if (pathname === '/') pathname = '/index.html';

  // Zabezpieczenie przed wyjściem poza katalog public (path traversal).
  const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Brak pliku — kierujemy do index.html (obsługa SPA) lub 404.
      if (pathname !== '/index.html') {
        return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
          if (e2) { res.writeHead(404); res.end('Not found'); return; }
          res.writeHead(200, { 'Content-Type': MIME['.html'] });
          res.end(html);
        });
      }
      res.writeHead(404); res.end('Not found'); return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) {
    const handled = await router.handle(req, res);
    if (!handled && !res.writableEnded) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Nieznany endpoint API.' }));
    }
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`\n  Gra edukacyjna — Matematyka i Logika`);
  console.log(`  Serwer działa:  http://localhost:${PORT}`);
  console.log(`  Zatrzymanie:    Ctrl + C\n`);
});

module.exports = server; // eksport do testów integracyjnych
