import test from 'node:test';
import assert from 'node:assert/strict';
import { cifrar, descifrar, validarDatos } from '../almacen.js';

// 100 000 es el mínimo aceptado al descifrar; así las pruebas son rápidas.
const IT = 100_000;
const datos = () => ({ v: 1, inicios: ['2026-10-04', '2026-11-01'], perfil: { ciclosEnRango: 'si', excluido: false } });
const rechaza = (p, msg) => assert.rejects(p, { message: msg });

test('ida y vuelta', async () => {
  const s = await cifrar('1234', datos(), IT);
  assert.equal(s.v, 1);
  assert.equal(s.kdf, 'PBKDF2-SHA256');
  assert.equal(s.iter, IT);
  assert.deepEqual(await descifrar('1234', s), datos());
});

test('PIN incorrecto', async () => {
  const s = await cifrar('1234', datos(), IT);
  await rechaza(descifrar('1235', s), 'PIN incorrecto');
  await rechaza(descifrar('', s), 'PIN incorrecto');
});

test('cifrar rechaza PIN vacío e iteraciones fuera de rango', async () => {
  await assert.rejects(cifrar('', datos(), IT));
  await assert.rejects(cifrar('1234', datos(), 10));
});

test('dos cifrados distintos: salt, iv y ct cambian', async () => {
  const a = await cifrar('1234', datos(), IT);
  const b = await cifrar('1234', datos(), IT);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ct, b.ct);
  assert.notEqual(a.salt, b.salt);
});

test('sobre manipulado', async () => {
  const s = await cifrar('1234', datos(), IT);
  // ct alterado: bien formado, falla la etiqueta GCM
  const ct = Buffer.from(s.ct, 'base64');
  ct[0] ^= 1;
  await rechaza(descifrar('1234', { ...s, ct: ct.toString('base64') }), 'PIN incorrecto');

  const malos = [
    { ...s, iter: 5 },
    { ...s, iter: 2_000_001 },
    { ...s, iter: '600000' },
    { ...s, iter: 1e9 },
    { ...s, v: 2 },
    { ...s, kdf: 'otro' },
    { ...s, salt: '!!!!' },
    { ...s, iv: 'AAAA' },            // largo incorrecto
    { ...s, ct: 'AAAA' },            // más corto que la etiqueta GCM
    { ...s, ct: s.ct + '$' },
    { ...s, salt: ' ' + s.salt.slice(1) },
    null, 'texto', [], 42,
  ];
  for (const m of malos) await rechaza(descifrar('1234', m), 'Archivo no válido');
  for (const campo of ['v', 'kdf', 'iter', 'salt', 'iv', 'ct']) {
    const { [campo]: _, ...sin } = s;
    await rechaza(descifrar('1234', sin), 'Archivo no válido');
  }
});

test('iter distinto dentro del rango se respeta al descifrar', async () => {
  const s = await cifrar('1234', datos(), 150_000);
  assert.equal(s.iter, 150_000);
  assert.deepEqual(await descifrar('1234', s), datos());
  await rechaza(descifrar('1234', { ...s, iter: 150_001 }), 'PIN incorrecto');
});

test('validarDatos: caso válido, ordena y quita repetidos', () => {
  const d = { v: 1, inicios: ['2026-11-01', '2026-10-04', '2026-11-01'], perfil: { ciclosEnRango: 'nose', excluido: true } };
  assert.deepEqual(validarDatos(d), { v: 1, inicios: ['2026-10-04', '2026-11-01'], perfil: { ciclosEnRango: 'nose', excluido: true } });
  assert.equal(d.inicios.length, 3); // no muta la entrada
  assert.deepEqual(validarDatos({ ...datos(), inicios: [] }).inicios, []);
  assert.ok(validarDatos({ ...datos(), inicios: ['2024-02-29'] })); // bisiesto real
});

test('validarDatos: perfil.revisado opcional, debe ser fecha real', () => {
  const p = (o) => ({ ...datos(), perfil: { ...datos().perfil, ...o } });
  assert.equal(validarDatos(p({ revisado: '2026-11-01' })).perfil.revisado, '2026-11-01');
  for (const x of ['2026-02-30', 123, null]) assert.throws(() => validarDatos(p({ revisado: x })), { message: 'Archivo no válido' }, String(x));
  assert.equal(Object.hasOwn(validarDatos(datos()).perfil, 'revisado'), false);
  assert.equal(Object.hasOwn(validarDatos(p({ revisado: undefined })).perfil, 'revisado'), false);
});

test('validarDatos: fechas imposibles o mal formadas', () => {
  for (const f of ['2026-02-30', '2025-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-1', '26-10-04', '2026/10/04', ' 2026-10-04', '2026-10-04T00:00', 20261004, null, {}]) {
    assert.throws(() => validarDatos({ ...datos(), inicios: [f] }), { message: 'Archivo no válido' }, String(f));
  }
});

test('validarDatos: límites y tipos', () => {
  const muchos = (n) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2000, 0, 1 + i)).toISOString().slice(0, 10));
  assert.equal(validarDatos({ ...datos(), inicios: muchos(500) }).inicios.length, 500);
  assert.throws(() => validarDatos({ ...datos(), inicios: muchos(501) }), { message: 'Archivo no válido' });
  const p = (o) => ({ ...datos(), perfil: { ...datos().perfil, ...o } });
  assert.throws(() => validarDatos(p({ ciclosEnRango: 'tal vez' })));
  assert.throws(() => validarDatos(p({ ciclosEnRango: undefined })));
  for (const x of ['false', 0, 1, null, undefined]) assert.throws(() => validarDatos(p({ excluido: x })), undefined, String(x));
  for (const d of [null, undefined, 'x', 5, [], { ...datos(), v: 2 }, { ...datos(), v: '1' }, { v: 1, perfil: datos().perfil }, { v: 1, inicios: datos().inicios }, { ...datos(), inicios: 'x' }, { ...datos(), inicios: {} }, { ...datos(), perfil: null }, { ...datos(), perfil: [] }]) {
    assert.throws(() => validarDatos(d), { message: 'Archivo no válido' });
  }
});

test('validarDatos: ignora campos extra', () => {
  const d = { ...datos(), extra: 1, perfil: { ...datos().perfil, otro: 'x' } };
  assert.deepEqual(validarDatos(d), datos());
});

test('validarDatos: __proto__ y objetos raros no contaminan prototipos', () => {
  const malo = JSON.parse('{"v":1,"inicios":[],"perfil":{"ciclosEnRango":"si","excluido":false},"__proto__":{"polluted":true}}');
  assert.throws(() => validarDatos(malo), { message: 'Archivo no válido' });
  const malo2 = JSON.parse('{"v":1,"inicios":[],"perfil":{"__proto__":{"polluted":true},"ciclosEnRango":"si","excluido":false}}');
  assert.throws(() => validarDatos(malo2), { message: 'Archivo no válido' });
  const malo3 = JSON.parse('{"v":1,"inicios":[],"perfil":{"__proto__":{"ciclosEnRango":"si","excluido":false}}}');
  assert.throws(() => validarDatos(malo3), { message: 'Archivo no válido' });
  class Raro { constructor() { Object.assign(this, datos()); } }
  assert.throws(() => validarDatos(new Raro()), { message: 'Archivo no válido' });
  assert.throws(() => validarDatos(new Map()));
  assert.throws(() => validarDatos({ ...datos(), inicios: [{ toString: () => '2026-10-04' }] }));
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
});

test('descifrar con datos internos inválidos da Archivo no válido', async () => {
  // Cifra a mano un JSON que no pasa validarDatos, con el PIN correcto.
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('1234'), 'PBKDF2', false, ['deriveKey']);
  const llave = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: IT }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, new TextEncoder().encode('{"v":2}')));
  const b = (u) => Buffer.from(u).toString('base64');
  await rechaza(descifrar('1234', { v: 1, kdf: 'PBKDF2-SHA256', iter: IT, salt: b(salt), iv: b(iv), ct: b(ct) }), 'Archivo no válido');
});

// ---- IndexedDB falso y flujo completo ----
import { esperaMs, crear, existe, guardar, cerrar, abrir, exportarBlob, borrarTodo, importar, validarFrase, ERR_PIN, ERR_ARCHIVO, ERR_FRASE } from '../almacen.js';

test('esperaMs', () => {
  assert.equal(esperaMs(4), 0);
  assert.equal(esperaMs(5), 30000);
  assert.equal(esperaMs(6), 60000);
  assert.equal(esperaMs(99), 3600000);
});

// Mínimo de IndexedDB: solo lo que usa almacen.js. Los eventos se disparan en microtareas.
function indexedDBFalso() {
  const m = new Map();
  const tarde = (f) => queueMicrotask(f);
  return {
    m,
    open() {
      const r = {};
      tarde(() => {
        r.result = {
          createObjectStore() {},
          close() {},
          transaction() {
            const tx = {};
            tarde(() => tarde(() => tarde(() => tarde(() => tx.error ? tx.onerror?.() : tx.oncomplete?.()))));
            tx.objectStore = () => {
              const pide = (f) => {
                const q = {};
                tarde(() => {
                  try { q.result = f(); q.onsuccess?.(); }
                  catch (e) { q.error = tx.error = e; q.onerror?.(); }
                });
                return q;
              };
              return {
                get: (k) => pide(() => m.get(k)),
                put: (v, k) => pide(() => { m.set(k, structuredClone(v)); }),
                add: (v, k) => pide(() => {
                  if (m.has(k)) throw Object.assign(new Error('existe'), { name: 'ConstraintError' });
                  m.set(k, structuredClone(v));
                }),
                clear: () => pide(() => { m.clear(); }),
              };
            };
            return tx;
          },
        };
        r.onupgradeneeded?.();
        r.onsuccess?.();
      });
      return r;
    },
  };
}

const F = 'una frase larga';
const vacio = () => ({ v: 1, inicios: [], perfil: { ciclosEnRango: 'si', excluido: false } });
const comoArchivo = (blob) => ({ size: blob.size, text: () => blob.text() });

test('validarFrase cuenta caracteres, no bytes', () => {
  assert.equal(validarFrase('123456789'), false);
  assert.equal(validarFrase('ñandú🌙🌙🌙🌙🌙'), true); // 10 caracteres
  assert.equal(validarFrase('a'.repeat(200)), true);
  assert.equal(validarFrase('a'.repeat(201)), false);
  assert.equal(validarFrase(undefined), false);
  assert.equal(validarFrase(1234567890), false);
});

test('almacén: crear, guardar, abrir, exportar con frase, borrar e importar', async () => {
  globalThis.indexedDB = indexedDBFalso();
  const d = (...inicios) => ({ v: 1, inicios, perfil: { ciclosEnRango: 'si', excluido: false } });
  const [d1, d2, d3] = [d('2026-10-04'), d('2026-10-04', '2026-11-01'), d('2026-11-01')];
  await crear('1234', d1);
  assert.equal(await existe(), true);
  await rechaza(crear('1234', d3), 'Ya hay datos');
  await guardar(d2);
  cerrar();
  assert.deepEqual(await abrir('1234'), d2);
  await rechaza(abrir('otro'), ERR_PIN);
  const blob = await exportarBlob(d2, F);
  await borrarTodo();
  assert.equal(await existe(), false);
  await crear('654321', vacio());
  assert.deepEqual(await importar(comoArchivo(blob), F), d2);
  cerrar();
  assert.deepEqual(await abrir('654321'), d2); // el PIN no cambió
  await rechaza(abrir('1234'), ERR_PIN);
  await guardar(d3);
  await borrarTodo();
});

test('importar: frase incorrecta da ERR_FRASE y no toca los datos', async () => {
  globalThis.indexedDB = indexedDBFalso();
  await crear('1234', vacio());
  const blob = await exportarBlob(vacio(), F);
  await rechaza(importar(comoArchivo(blob), 'otra frase larga'), ERR_FRASE);
  await rechaza(importar(comoArchivo(blob), ''), ERR_FRASE);
  await rechaza(importar({ size: 2, text: async () => '{}' }, F), ERR_ARCHIVO);
  await rechaza(importar({ size: 2, text: async () => 'no json' }, F), ERR_ARCHIVO);
  assert.equal(ERR_FRASE, 'Frase incorrecta');
  await borrarTodo();
});

test('exportar: frase corta falla; 10 caracteres con emoji valen', async () => {
  globalThis.indexedDB = indexedDBFalso();
  await crear('1234', vacio());
  await rechaza(exportarBlob(vacio(), '123456789'), 'Frase muy corta');
  const blob = await exportarBlob(vacio(), 'ñandú🌙🌙🌙🌙🌙');
  assert.deepEqual(await importar(comoArchivo(blob), 'ñandú🌙🌙🌙🌙🌙'), vacio());
  await borrarTodo();
});

test('exportar e importar sin sesión fallan', async () => {
  globalThis.indexedDB = indexedDBFalso();
  cerrar();
  await rechaza(exportarBlob(vacio(), F), 'Almacén bloqueado');
  await rechaza(importar({ size: 2, text: async () => '{}' }, F), 'Almacén bloqueado');
});

test('importar: más de 1 MB se rechaza sin leer', async () => {
  globalThis.indexedDB = indexedDBFalso();
  await crear('1234', vacio());
  let leido = false;
  await rechaza(importar({ size: 1_048_577, text: async () => { leido = true; return ''; } }, F), ERR_ARCHIVO);
  assert.equal(leido, false);
  await borrarTodo();
});
