// Serveur local avec les mêmes adresses que Vercel (/projets/akwaone sans .html).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'text/xml' };
const port = process.env.PORT || 8000;
http.createServer(async (q, r) => {
  const chemin = normalize(decodeURIComponent(q.url.split('?')[0]));
  const essais = chemin === '/' ? ['index.html'] : extname(chemin) ? [chemin] : [chemin + '.html'];
  for (const [f, code] of [...essais.map((f) => [f, 200]), ['404.html', 404]]) {
    try {
      const corps = await readFile(join('.', f));
      r.writeHead(code, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
      return r.end(corps);
    } catch { /* essai suivant */ }
  }
  r.writeHead(404).end();
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
