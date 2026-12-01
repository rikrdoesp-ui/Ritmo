// Servidor estático mínimo para probar Ritmo en local:  node tools/servir.mjs [puerto]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const raiz = new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const puerto = Number(process.argv[2]) || 5173;

createServer(async (req, res) => {
  try {
    const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[/\\]+/, '') || 'index.html';
    if (ruta.startsWith('..') || /(^|[/\\])\./.test(ruta)) throw 0; // nada fuera de la raíz ni ocultos
    const cuerpo = await readFile(join(raiz, ruta));
    res.writeHead(200, { 'Content-Type': tipos[extname(ruta)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(cuerpo);
  } catch { res.writeHead(404).end(); }
}).listen(puerto, '127.0.0.1', () => console.log(`Ritmo en http://localhost:${puerto}`));
