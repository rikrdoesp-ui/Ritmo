import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXTOS, MODOS, OPCIONES_MODO } from '../textos.js';

// Todas las cadenas de un modo, incluidas las de `motivo` y las que devuelven las funciones.
const cadenas = (modo) => Object.values(TEXTOS[modo]).flatMap((v) =>
  typeof v === 'string' ? [v] : typeof v === 'function' ? [v(6, '26 a 30'), v(2)] : Object.values(v));

test('los dos modos tienen las mismas claves', () => {
  assert.deepEqual(MODOS, ['mujer', 'hombre']);
  assert.deepEqual(Object.keys(TEXTOS.hombre).sort(), Object.keys(TEXTOS.mujer).sort());
  assert.deepEqual(Object.keys(TEXTOS.hombre.motivo).sort(), Object.keys(TEXTOS.mujer.motivo).sort());
  assert.deepEqual(OPCIONES_MODO.map((o) => o[0]), MODOS);
});

test('el modo hombre no dice "me vino" ni "te vino"', () => {
  for (const s of cadenas('hombre')) assert.doesNotMatch(s, /me vino|te vino/i, s);
});

test('ningún texto dice "seguro", "no hay riesgo" ni habla del sexo del bebé', () => {
  for (const modo of MODOS) for (const s of cadenas(modo)) assert.doesNotMatch(s, /seguro|no hay riesgo|ni[ñn][oa]/i, s);
});

test('los textos exactos pedidos por Ricardo', () => {
  assert.equal(TEXTOS.mujer.btnHoy, 'Me vino hoy');
  assert.equal(TEXTOS.hombre.btnHoy, 'Le vino hoy');
  assert.equal(TEXTOS.hombre.btnOtro, 'Le vino otro día');
  assert.equal(TEXTOS.hombre.alto, '¡Pilas, fren! Hoy el pelaíto puede llegar. Ponte el condón.');
  assert.equal(TEXTOS.mujer.muybajoRegla, TEXTOS.hombre.muybajoRegla);
});
