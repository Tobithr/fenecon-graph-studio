import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, 'dist');

const HOST = process.env.HOST || '127.0.0.1';
const BASE_PORT = Number(process.env.PORT) || 4173;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
    });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

function handleRequest(req, res) {
  const urlObj = new URL(req.url || '/', `http://${HOST}:${BASE_PORT}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  const safeRel = path
    .normalize(pathname === '/' ? '/index.html' : pathname)
    .replace(/^(\.\.[/\\])+/, '');
  const candidate = path.join(DIST_DIR, safeRel);

  if (
    candidate.startsWith(DIST_DIR) &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    serveFile(res, candidate);
    return;
  }

  const fallback = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(fallback)) {
    serveFile(res, fallback);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Build not found. Please run "npm run build" first.');
}

function startServer(port, attemptsLeft = 10) {
  const server = http.createServer(handleRequest);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && attemptsLeft > 0) {
      startServer(port + 1, attemptsLeft - 1);
    } else {
      console.error('Fehler beim Starten des Servers:', err.message);
      process.exit(1);
    }
  });

  server.listen(port, HOST, () => {
    const url = `http://${HOST}:${port}`;
    console.log('');
    console.log('  ====================================================');
    console.log(`    FENECON Graph Studio laeuft unter: ${url}`);
    console.log('    100% lokal im Browser - keine Daten gehen online.');
    console.log('    Zum Beenden einfach dieses Fenster schliessen.');
    console.log('  ====================================================');
    console.log('');

    const shouldOpen =
      process.env.OPEN_BROWSER === '1' || process.argv.includes('--open');
    if (shouldOpen) {
      const cmd =
        process.platform === 'win32'
          ? `start "" "${url}"`
          : process.platform === 'darwin'
            ? `open "${url}"`
            : `xdg-open "${url}"`;
      exec(cmd, () => {});
    }
  });
}

startServer(BASE_PORT);
