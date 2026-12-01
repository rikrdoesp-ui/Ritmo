import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Comprueba que el service worker precachea todo lo que la app necesita sin conexión.
const RAIZ = new URL('../', import.meta.url);
const leer = (nombre) => readFileSync(new URL(nombre, RAIZ), 'utf8');

const sw = leer('sw.js');
const m = sw.match(/const FILES = \[([\s\S]*?)\];/);
assert.ok(m, 'No encuentro "const FILES = [ ... ];" en sw.js');
const FILES = [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]);
assert.ok(FILES.length > 0, 'El arreglo FILES de sw.js está vacío');
const enLista = (ruta) => FILES.includes(ruta);

// Imports relativos del mismo directorio: from './x.js' o import './x.js'.
const importesRelativos = (texto) =>
  [...texto.matchAll(/(?:\bfrom|\bimport)\s*['"](\.\/[^'"]+)['"]/g)].map((x) => x[1]);

const alcanzables = (entrada) => {
  const vistos = new Set();
  const cola = [entrada];
  while (cola.length) {
    const nombre = cola.shift();
    if (vistos.has(nombre)) continue;
    vistos.add(nombre);
    for (const spec of importesRelativos(leer(nombre))) cola.push(spec.slice(2));
  }
  return vistos;
};

test('cada entrada de FILES existe en la raíz del proyecto', () => {
  for (const f of FILES) {
    if (f === './') continue;
    assert.ok(existsSync(new URL(f.slice(2), RAIZ)), `${f} está en FILES de sw.js pero no existe`);
  }
});

test('app.js y todos los módulos que importa (recursivo) están en FILES', () => {
  for (const nombre of alcanzables('app.js')) {
    assert.ok(enLista('./' + nombre), `./${nombre} se importa desde app.js pero falta en FILES de sw.js`);
  }
});

test('cada href/src local de index.html está en FILES', () => {
  const html = leer('index.html');
  const locales = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)]
    .map((x) => x[1])
    .filter((v) => !/^(https?:|data:|mailto:|#)/.test(v))
    .map((v) => v.replace(/^\.\//, ''));
  assert.ok(locales.length > 0, 'No encuentro href/src locales en index.html');
  for (const v of locales) {
    assert.ok(enLista('./' + v), `./${v} se referencia en index.html pero falta en FILES de sw.js`);
  }
});

test('index.html y la raíz "./" están en FILES', () => {
  assert.ok(enLista('./index.html'), './index.html falta en FILES de sw.js');
  assert.ok(enLista('./'), './ falta en FILES de sw.js');
});
