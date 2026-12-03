import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXTOS, MODOS, OPCIONES_MODO, TEXTO_ESTADO, CORTO, LECTOR, textosHoy } from '../textos.js';
import { evaluar, estadoDia, ventana, sumarDias } from '../ciclo.js';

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
  const todas = [...MODOS.flatMap(cadenas), ...Object.values(TEXTO_ESTADO), ...Object.values(CORTO), ...Object.values(LECTOR)];
  for (const s of todas) assert.doesNotMatch(s, /seguro|no hay riesgo|ni[ñn][oa]/i, s);
});

test('los textos exactos pedidos por Ricardo', () => {
  assert.equal(TEXTOS.mujer.btnHoy, 'Me vino hoy');
  assert.equal(TEXTOS.hombre.btnHoy, 'Le vino hoy');
  assert.equal(TEXTOS.hombre.btnOtro, 'Le vino otro día');
  assert.equal(TEXTOS.hombre.alto, '¡Pilas, fren! Hoy el pelaíto puede llegar. Ponte el condón.');
  assert.equal(TEXTOS.mujer.muybajoRegla, TEXTOS.hombre.muybajoRegla);
});

test('el diálogo de corregir fecha: tercera persona en hombre y fechas dentro del texto', () => {
  for (const modo of MODOS) {
    const s = TEXTOS[modo].corregirTexto('10 de noviembre', '24 de noviembre', 14);
    assert.match(s, /10 de noviembre.*14 días.*24 de noviembre/);
  }
  assert.match(TEXTOS.mujer.corregirTexto('a', 'b', 1), /^Ya tienes anotada/);
  assert.match(TEXTOS.hombre.corregirTexto('a', 'b', 1), /^Ya tiene anotada/);
});

// textosHoy con datos reales: hoy es el día `dia` del ciclo que empieza en el último inicio.
const hoyEn = (inicios, perfil, dia, modo = 'mujer') => {
  const datos = { v: 1, inicios, perfil: { excluido: false, ...perfil } };
  const hoy = sumarDias(inicios.at(-1), dia - 1);
  return textosHoy(modo, estadoDia(datos, hoy, hoy), evaluar(datos, hoy), ventana(datos, hoy));
};
const dosCiclos = ['2026-08-01', '2026-08-29', '2026-09-26']; // dos ciclos de 28 días
const si = { ciclosEnRango: 'si' };

test('textosHoy: "No sé" con un inicio no dice que no sabe nada de ti', () => {
  const r = hoyEn(['2026-10-01'], { ciclosEnRango: 'nose' }, 3);
  assert.equal(r.estado, 'Faltan datos');
  assert.equal(r.detalle, TEXTOS.mujer.motivo['faltan-ciclos']);
  assert.doesNotMatch(r.detalle, /nada de/);
  assert.equal(r.motivo, '');
});

test('textosHoy: retraso con el método sin aplicar explica el motivo', () => {
  const r = hoyEn(['2026-10-01'], { ciclosEnRango: 'no' }, 40);
  assert.equal(r.estado, TEXTO_ESTADO.retraso);
  assert.equal(r.detalle, TEXTOS.mujer.retraso);
  assert.equal(r.motivo, 'El método no aplica ahora. ' + TEXTOS.mujer.motivo['perfil-no']);
  assert.equal(hoyEn(dosCiclos, si, 40).motivo, ''); // aplicando, no hay motivo
});

test('textosHoy: bajo, muy bajo y alto según el día', () => {
  assert.equal(hoyEn(dosCiclos, si, 9).detalle, TEXTOS.mujer.bajo);
  assert.match(hoyEn(dosCiclos, si, 9).motivo, /Método de Días Fijos/); // día 9 está en 8 a 19
  assert.equal(hoyEn(dosCiclos, si, 12).motivo, '');
  assert.equal(hoyEn(dosCiclos, si, 5).detalle, TEXTOS.mujer.muybajoRegla);
  assert.equal(hoyEn(dosCiclos, si, 6).detalle, TEXTOS.mujer.muybajo);
  const alto = hoyEn(dosCiclos, si, 12);
  assert.equal(alto.estado, 'Riesgo alto: usa condón');
  assert.equal(alto.detalle, TEXTOS.mujer.alto + ' Los días 11 a 17 del ciclo tienen riesgo alto.');
});

test('textosHoy: mujer y hombre usan su propio texto y la ventana general dice cuántos ciclos', () => {
  const m = hoyEn(dosCiclos, si, 12, 'mujer');
  const h = hoyEn(dosCiclos, si, 12, 'hombre');
  assert.notEqual(m.detalle, h.detalle);
  assert.match(h.detalle, /^¡Pilas, fren!/);
  assert.equal(m.ventana, TEXTOS.mujer.ventanaGeneral(2));
  assert.equal(h.ventana, TEXTOS.hombre.ventanaGeneral(2));
});

test('el resumen de la semana habla de los próximos 7 días', () => {
  for (const modo of MODOS) assert.equal(TEXTOS[modo].sinAltos, 'En los próximos 7 días no hay días de riesgo alto');
});
