import test from 'node:test';
import assert from 'node:assert/strict';
import { cifrar, descifrar, validarDatos } from '../almacen.js';

// 100 000 es el mínimo aceptado al descifrar; así las pruebas son rápidas.
const IT = 100_000;
const datos = () => ({ v: 1, inicios: ['2026-10-04', '2026-11-01'], perfil: { ciclosEnRango: 'si', excluido: false, modo: 'mujer' } });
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
  assert.deepEqual(validarDatos(d), { v: 1, inicios: ['2026-10-04', '2026-11-01'], perfil: { ciclosEnRango: 'nose', excluido: true, modo: 'mujer' } });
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
const vacio = () => ({ v: 1, inicios: [], perfil: { ciclosEnRango: 'si', excluido: false, modo: 'mujer' } });
const comoArchivo = (blob) => ({ size: blob.size, text: () => blob.text() });

test('validarFrase cuenta caracteres, no bytes', () => {
  assert.equal(validarFrase('12345678901'), false); // 11
  assert.equal(validarFrase('123456789012'), true); // 12
  assert.equal(validarFrase('ñandú🌙🌙🌙🌙🌙🌙🌙'), true); // 12 caracteres
  assert.equal(validarFrase('a'.repeat(200)), true);
  assert.equal(validarFrase('a'.repeat(201)), false);
  assert.equal(validarFrase(undefined), false);
  assert.equal(validarFrase(1234567890), false);
});

test('almacén: crear, guardar, abrir, exportar con frase, borrar e importar', async () => {
  globalThis.indexedDB = indexedDBFalso();
  const d = (...inicios) => ({ v: 1, inicios, perfil: { ciclosEnRango: 'si', excluido: false, modo: 'mujer' } });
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

test('exportar: frase corta falla; 12 caracteres con emoji valen', async () => {
  globalThis.indexedDB = indexedDBFalso();
  await crear('1234', vacio());
  await rechaza(exportarBlob(vacio(), '123456789'), 'Frase muy corta');
  const blob = await exportarBlob(vacio(), 'ñandú🌙🌙🌙🌙🌙🌙🌙');
  assert.deepEqual(await importar(comoArchivo(blob), 'ñandú🌙🌙🌙🌙🌙🌙🌙'), vacio());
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

// ---- Código de recuperación y sobre v2 ----
import { recuperar, nuevoCodigo, codigoPendiente, confirmarCodigo, coincideCodigo, ERR_CODIGO, ERR_CODIGO_FORMATO } from '../almacen.js';

const RE_CODIGO = /^([ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}-){4}[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}$/;
const dd = (...inicios) => ({ v: 1, inicios, perfil: { ciclosEnRango: 'si', excluido: false, modo: 'mujer' } });

test('v2: crear devuelve código de 5 grupos de 4; dos códigos son distintos', async () => {
  globalThis.indexedDB = indexedDBFalso();
  const a = await crear('123456', vacio());
  assert.match(a, RE_CODIGO);
  assert.equal(codigoPendiente(), a);
  await confirmarCodigo();
  assert.equal(codigoPendiente(), null);
  await borrarTodo();
  const b = await crear('123456', vacio());
  assert.match(b, RE_CODIGO);
  assert.notEqual(a, b);
  await borrarTodo();
});

test('v2: el sobre guardado tiene la forma esperada y no contiene PIN ni código', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const codigo = await crear('123456', dd('2026-10-04'));
  const s = bd.m.get('sobre');
  assert.deepEqual(Object.keys(s).sort(), ['datos', 'pin', 'rec', 'recOk', 'v']);
  assert.equal(s.v, 2);
  for (const k of ['pin', 'rec']) {
    assert.equal(s[k].iter, 600_000);
    assert.equal(s[k].kdf, 'PBKDF2-SHA256');
    assert.equal(Buffer.from(s[k].salt, 'base64').length, 16);
    assert.equal(Buffer.from(s[k].ct, 'base64').length, 48);
  }
  assert.notEqual(s.pin.salt, s.rec.salt);
  const texto = JSON.stringify(s);
  assert.ok(!texto.includes('123456') && !texto.includes(codigo.replaceAll('-', '')));
  await borrarTodo();
});

test('v2: abrir, guardar + cerrar + abrir conserva; guardar no cambia las envolturas', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  await crear('123456', vacio());
  const antes = structuredClone(bd.m.get('sobre'));
  const d = dd('2026-10-04', '2026-11-01');
  await guardar(d);
  const despues = bd.m.get('sobre');
  assert.deepEqual(despues.pin, antes.pin);
  assert.deepEqual(despues.rec, antes.rec);
  assert.notEqual(despues.datos.iv, antes.datos.iv);
  cerrar();
  assert.equal(codigoPendiente(), null);
  assert.deepEqual(await abrir('123456'), d);
  await rechaza(abrir('654321'), ERR_PIN);
  await rechaza(abrir(''), ERR_PIN);
  await borrarTodo();
});

test('v2: recuperar con el código pone PIN nuevo; el viejo ya no sirve; el código sigue sirviendo', async () => {
  globalThis.indexedDB = indexedDBFalso();
  const d = dd('2026-10-04');
  const codigo = await crear('123456', d);
  cerrar();
  assert.deepEqual(await recuperar(codigo, '7654321'), d);
  await guardar(dd('2026-10-04', '2026-11-01')); // la sesión quedó abierta
  cerrar();
  assert.deepEqual(await abrir('7654321'), dd('2026-10-04', '2026-11-01'));
  cerrar();
  await rechaza(abrir('123456'), ERR_PIN);
  assert.deepEqual(await recuperar(codigo, '11112222'), dd('2026-10-04', '2026-11-01'));
  await borrarTodo();
});

test('v2: recuperar con código incorrecto o mal formado; normaliza', async () => {
  globalThis.indexedDB = indexedDBFalso();
  const d = dd('2026-10-04');
  const codigo = await crear('123456', d);
  cerrar();
  const otro = codigo.slice(0, -1) + (codigo.endsWith('A') ? 'B' : 'A');
  await rechaza(recuperar(otro, '7654321'), ERR_CODIGO);
  assert.equal(ERR_CODIGO, 'Código incorrecto');
  for (const malo of ['', 'ABC', codigo + 'A', codigo.replace(/^./, '0'), codigo.replace(/^./, 'O'), codigo.replace(/^./, 'U'), null, undefined, 42]) {
    await rechaza(recuperar(malo, '7654321'), ERR_CODIGO_FORMATO);
  }
  assert.equal(ERR_CODIGO_FORMATO, 'Código no válido');
  await rechaza(abrir('7654321'), ERR_PIN); // los intentos fallidos no cambiaron el PIN
  const sucio = ' ' + codigo.toLowerCase().replaceAll('-', ' ') + ' ';
  assert.deepEqual(await recuperar(sucio, '7654321'), d);
  await borrarTodo();
});

test('v2: nuevoCodigo invalida el anterior', async () => {
  globalThis.indexedDB = indexedDBFalso();
  const viejo = await crear('123456', vacio());
  await confirmarCodigo();
  const nuevo = await nuevoCodigo();
  assert.match(nuevo, RE_CODIGO);
  assert.notEqual(nuevo, viejo);
  assert.equal(codigoPendiente(), nuevo);
  await confirmarCodigo();
  cerrar();
  await rechaza(recuperar(viejo, '7654321'), ERR_CODIGO);
  assert.deepEqual(await recuperar(nuevo, '7654321'), vacio());
  cerrar();
  await rechaza(nuevoCodigo(), 'Almacén bloqueado');
  await borrarTodo();
});

test('migración v1 -> v2: se abre con el PIN, queda en v2 y deja un código que funciona', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const d = dd('2026-10-04', '2026-11-01');
  bd.m.set('sobre', await cifrar('123456', d, IT));
  assert.equal(bd.m.get('sobre').v, 1);
  assert.equal(codigoPendiente(), null);
  assert.deepEqual(await abrir('123456'), d);
  assert.equal(bd.m.get('sobre').v, 2);
  const codigo = codigoPendiente();
  assert.match(codigo, RE_CODIGO);
  await confirmarCodigo(); // la usuaria escribió el último grupo
  cerrar();
  assert.deepEqual(await abrir('123456'), d); // ya v2
  assert.equal(codigoPendiente(), null);
  cerrar();
  assert.deepEqual(await recuperar(codigo, '7654321'), d);
  await borrarTodo();
  // un v1 con PIN malo no se migra, y un v1 no tiene código
  bd.m.set('sobre', await cifrar('123456', d, IT));
  await rechaza(abrir('000000'), ERR_PIN);
  assert.equal(bd.m.get('sobre').v, 1);
  await rechaza(recuperar('ABCD-EFGH-JKMN-PQRS-TVWX', '7654321'), ERR_CODIGO);
  await borrarTodo();
});

test('sobre v2 manipulado: ERR_ARCHIVO', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const codigo = await crear('123456', vacio());
  const bueno = structuredClone(bd.m.get('sobre'));
  cerrar();
  const cambia = (f) => { const s = structuredClone(bueno); f(s); return s; };
  const malos = [
    cambia((s) => { delete s.pin; }),
    cambia((s) => { delete s.rec; }),
    cambia((s) => { delete s.datos; }),
    cambia((s) => { delete s.pin.salt; }),
    cambia((s) => { s.pin.ct = '!!!!' + s.pin.ct.slice(4); }),
    cambia((s) => { s.rec.iv = 'AAAA'; }),
    cambia((s) => { s.datos.iv = 'AAAA'; }),
    cambia((s) => { s.datos.ct = 'AAAA'; }),
    cambia((s) => { s.pin.salt = s.pin.salt.slice(0, -4); }),
    cambia((s) => { s.pin.iter = 5; }),
    cambia((s) => { s.rec.kdf = 'otro'; }),
    cambia((s) => { s.pin = 'x'; }),
    cambia((s) => { s.v = 3; }),
    'texto', [], 7,
  ];
  for (const m of malos) {
    bd.m.set('sobre', m);
    await rechaza(abrir('123456'), ERR_ARCHIVO);
    await rechaza(recuperar(codigo, '7654321'), ERR_ARCHIVO);
  }
  // etiqueta GCM de los datos alterada (bien formada): ERR_ARCHIVO una vez abierta la DEK
  const ct = Buffer.from(bueno.datos.ct, 'base64'); ct[0] ^= 1;
  bd.m.set('sobre', cambia((s) => { s.datos.ct = ct.toString('base64'); }));
  await rechaza(abrir('123456'), ERR_ARCHIVO);
  await borrarTodo();
});

test('v2: si la app se cierra antes de confirmar el código, al abrir se genera otro y el viejo deja de servir', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const d = dd('2026-10-04');
  const viejo = await crear('123456', d);
  assert.equal(bd.m.get('sobre').recOk, false);
  cerrar(); // se bloqueó sin escribir el último grupo
  assert.deepEqual(await abrir('123456'), d);
  const nuevo = codigoPendiente();
  assert.match(nuevo, RE_CODIGO);
  assert.notEqual(nuevo, viejo);
  await confirmarCodigo();
  assert.equal(bd.m.get('sobre').recOk, true);
  cerrar();
  await rechaza(recuperar(viejo, '7654321'), ERR_CODIGO);
  assert.deepEqual(await abrir('123456'), d);
  assert.equal(codigoPendiente(), null); // confirmado: ya no se regenera
  cerrar();
  assert.deepEqual(await recuperar(nuevo, '7654321'), d);
  await borrarTodo();
});

// ---- Escrituras concurrentes y código nuevo en dos pasos ----

test('nuevoCodigo y guardar a la vez: quedan los datos nuevos y, tras confirmar, sirve el código nuevo', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const d2 = dd('2026-10-04', '2026-11-01');
  const viejo = await crear('123456', vacio());
  await confirmarCodigo();
  const [nuevo] = await Promise.all([nuevoCodigo(), guardar(d2)]);
  await confirmarCodigo();
  cerrar();
  assert.deepEqual(await abrir('123456'), d2);
  cerrar();
  await rechaza(recuperar(viejo, '7654321'), ERR_CODIGO);
  assert.deepEqual(await recuperar(nuevo, '7654321'), d2);
  await borrarTodo();
});

test('confirmarCodigo y guardar a la vez: recOk true y datos nuevos', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const d2 = dd('2026-10-04');
  await crear('123456', vacio());
  await Promise.all([confirmarCodigo(), guardar(d2)]);
  assert.equal(bd.m.get('sobre').recOk, true);
  cerrar();
  assert.deepEqual(await abrir('123456'), d2);
  await borrarTodo();
});

test('borrarTodo y luego guardar con una sesión vieja: lanza y no resucita el sobre', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  await crear('123456', vacio());
  // otra pestaña borra: el disco queda vacío pero esta sesión sigue en memoria
  bd.m.clear();
  await rechaza(guardar(dd('2026-10-04')), 'Almacén bloqueado');
  assert.equal(bd.m.size, 0);
  await rechaza(nuevoCodigo(), 'Almacén bloqueado');
  assert.equal(bd.m.size, 0);
  await borrarTodo();
  await rechaza(guardar(dd('2026-10-04')), 'Almacén bloqueado');
  assert.equal(bd.m.size, 0);
});

test('nuevoCodigo sin confirmar: al cerrar y abrir no hay pendiente y sigue sirviendo el viejo', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const d = dd('2026-10-04');
  const viejo = await crear('123456', d);
  await confirmarCodigo();
  const nuevo = await nuevoCodigo();
  assert.ok(bd.m.get('sobre').recNuevo);
  assert.equal(coincideCodigo(nuevo.toLowerCase().replaceAll('-', ' ')), true);
  assert.equal(coincideCodigo(viejo), false);
  cerrar();
  assert.deepEqual(await abrir('123456'), d);
  assert.equal(codigoPendiente(), null);
  assert.equal(coincideCodigo(nuevo), false);
  assert.equal('recNuevo' in bd.m.get('sobre'), false);
  cerrar();
  await rechaza(recuperar(nuevo, '7654321'), ERR_CODIGO);
  assert.deepEqual(await recuperar(viejo, '7654321'), d);
  await borrarTodo();
});

test('nuevoCodigo + confirmarCodigo: el viejo deja de servir y el nuevo sirve', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const viejo = await crear('123456', vacio());
  await confirmarCodigo();
  const nuevo = await nuevoCodigo();
  await confirmarCodigo();
  assert.equal('recNuevo' in bd.m.get('sobre'), false);
  assert.equal(bd.m.get('sobre').recOk, true);
  cerrar();
  await rechaza(recuperar(viejo, '7654321'), ERR_CODIGO);
  assert.deepEqual(await recuperar(nuevo, '7654321'), vacio());
  await borrarTodo();
});

test('confirmarCodigo no promueve un código nuevo que pidió otra pestaña', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  await crear('123456', vacio());
  await confirmarCodigo();
  await nuevoCodigo();
  const de_otra = structuredClone(bd.m.get('sobre'));
  de_otra.recNuevo = { ...de_otra.recNuevo, salt: Buffer.alloc(16, 7).toString('base64') }; // otro recNuevo en disco
  bd.m.set('sobre', de_otra);
  await rechaza(confirmarCodigo(), 'Código desactualizado');
  assert.deepEqual(bd.m.get('sobre').rec, de_otra.rec);
  await borrarTodo();
});

test('dos abrir concurrentes de un v1: queda v2 y el código pendiente vigente funciona', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const d = dd('2026-10-04');
  bd.m.set('sobre', await cifrar('123456', d, IT));
  const r = await Promise.all([abrir('123456'), abrir('123456')]);
  assert.deepEqual(r, [d, d]);
  assert.equal(bd.m.get('sobre').v, 2);
  const codigo = codigoPendiente();
  assert.match(codigo, RE_CODIGO);
  await confirmarCodigo();
  cerrar();
  assert.deepEqual(await recuperar(codigo, '7654321'), d);
  assert.deepEqual(await abrir('7654321'), d);
  await borrarTodo();
});

test('sobre v2 sin recOk booleano o con recNuevo malformado: ERR_ARCHIVO', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const codigo = await crear('123456', vacio());
  const bueno = structuredClone(bd.m.get('sobre'));
  cerrar();
  const cambia = (f) => { const s = structuredClone(bueno); f(s); return s; };
  for (const m of [
    cambia((s) => { delete s.recOk; }),
    cambia((s) => { s.recOk = 'true'; }),
    cambia((s) => { s.recOk = 1; }),
    cambia((s) => { s.recNuevo = 'x'; }),
    cambia((s) => { s.recNuevo = { ...s.rec, ct: 'AAAA' }; }),
    cambia((s) => { s.recNuevo = { ...s.rec, kdf: 'otro' }; }),
  ]) {
    bd.m.set('sobre', m);
    await rechaza(abrir('123456'), ERR_ARCHIVO);
    await rechaza(recuperar(codigo, '7654321'), ERR_ARCHIVO);
  }
  await borrarTodo();
});

test('validarDatos: perfil.modo opcional (ausente = mujer), solo mujer u hombre, siempre en la salida', () => {
  const p = (o) => ({ ...datos(), perfil: { ciclosEnRango: 'si', excluido: false, ...o } });
  assert.equal(validarDatos(p({})).perfil.modo, 'mujer');
  assert.equal(validarDatos(p({ modo: 'mujer' })).perfil.modo, 'mujer');
  assert.equal(validarDatos(p({ modo: 'hombre' })).perfil.modo, 'hombre');
  for (const x of ['otro', '', null, 1, true, ['hombre']]) assert.throws(() => validarDatos(p({ modo: x })), { message: 'Archivo no válido' }, String(x));
});

// ---- Auditoría: sesión vieja, código desactualizado, candado, frase, Unicode, actualizar ----
import { avisoFrase, actualizar } from '../almacen.js';

test('sesión vieja tras borrarTodo + cuenta nueva en otra pestaña: guardar y actualizar lanzan y el sobre nuevo queda intacto', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const otra = indexedDBFalso();
  globalThis.indexedDB = otra;
  await crear('999999', dd('2026-01-01')); // la cuenta "nueva", con otra DEK
  const sobreNuevo = structuredClone(otra.m.get('sobre'));
  globalThis.indexedDB = bd;
  await crear('123456', dd('2026-10-04')); // esta pestaña: sesión con la DEK vieja
  bd.m.set('sobre', sobreNuevo); // otra pestaña borró todo y creó la cuenta nueva
  await rechaza(guardar(dd('2026-10-04')), 'Almacén bloqueado');
  await rechaza(actualizar((d) => d), 'Almacén bloqueado');
  assert.deepEqual(bd.m.get('sobre'), sobreNuevo);
  await borrarTodo();
});

test('confirmarCodigo del primer código tras regeneración en otra pestaña: Código desactualizado', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  await crear('123456', vacio()); // pendienteEnv = rec del primer código
  const otra = structuredClone(bd.m.get('sobre'));
  otra.rec = { ...otra.rec, salt: Buffer.alloc(16, 9).toString('base64') }; // otra pestaña regeneró el código
  bd.m.set('sobre', otra);
  await rechaza(confirmarCodigo(), 'Código desactualizado');
  assert.equal(bd.m.get('sobre').recOk, false);
  await borrarTodo();
});

test('borrarTodo concurrente con una escritura no resucita el sobre', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  await crear('123456', vacio());
  await Promise.allSettled([guardar(dd('2026-10-04')), borrarTodo()]);
  assert.equal(bd.m.size, 0);
  await crear('123456', vacio());
  await Promise.allSettled([actualizar((d) => ({ ...d, inicios: ['2026-10-04'] })), borrarTodo()]);
  assert.equal(bd.m.size, 0);
});

test('validarFrase: 11 no, 12 sí', () => {
  assert.equal(validarFrase('a'.repeat(11)), false);
  assert.equal(validarFrase('a'.repeat(12)), true);
});

test('avisoFrase: solo dígitos o una palabra avisan; varias palabras no', () => {
  assert.match(avisoFrase('123456789012'), /varias palabras/);
  assert.match(avisoFrase('contraseñalarga'), /varias palabras/);
  assert.equal(avisoFrase('tres palabras juntas'), null);
  assert.equal(avisoFrase(undefined), null);
});

test('Unicode: PIN y frase con ñ en NFD abren lo creado en NFC', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  const nfc = 'añoñoño1'.normalize('NFC');
  const nfd = nfc.normalize('NFD');
  assert.notEqual(nfc, nfd);
  await crear(nfc, dd('2026-10-04'));
  cerrar();
  assert.deepEqual(await abrir(nfd), dd('2026-10-04'));
  const blob = await exportarBlob(vacio(), 'frase con ñ y más palabras'.normalize('NFC'));
  assert.deepEqual(await importar(comoArchivo(blob), 'frase con ñ y más palabras'.normalize('NFD')), vacio());
  await borrarTodo();
});

test('Unicode: datos creados con el texto crudo (sin normalizar) todavía se abren', async () => {
  const nfd = 'añoñoño1'.normalize('NFD');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(nfd), 'PBKDF2', false, ['deriveKey']);
  const llave = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: IT }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, new TextEncoder().encode(JSON.stringify(datos()))));
  const b = (u) => Buffer.from(u).toString('base64');
  const sobre = { v: 1, kdf: 'PBKDF2-SHA256', iter: IT, salt: b(salt), iv: b(iv), ct: b(ct) };
  assert.deepEqual(await descifrar(nfd, sobre), datos());
  await rechaza(descifrar(nfd + 'x', sobre), ERR_PIN);
});

test('actualizar aplica sobre lo del disco: dos concurrentes con fechas distintas dejan las dos', async () => {
  const bd = indexedDBFalso();
  globalThis.indexedDB = bd;
  await crear('123456', vacio());
  const agrega = (f) => actualizar((d) => ({ ...d, inicios: [...d.inicios, f] }));
  const [a, b] = await Promise.all([agrega('2026-10-04'), agrega('2026-11-01')]);
  assert.deepEqual(a.inicios, ['2026-10-04']);
  assert.deepEqual(b.inicios, ['2026-10-04', '2026-11-01']);
  cerrar();
  assert.deepEqual((await abrir('123456')).inicios, ['2026-10-04', '2026-11-01']);
  // si cambiar lanza o devuelve datos inválidos, no se escribe
  const antes = structuredClone(bd.m.get('sobre'));
  await assert.rejects(actualizar(() => { throw new Error('no'); }), { message: 'no' });
  await rechaza(actualizar(() => ({ v: 1 })), ERR_ARCHIVO);
  assert.deepEqual(bd.m.get('sobre'), antes);
  await borrarTodo();
});
