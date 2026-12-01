import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ciclos, evaluar, estadoDia, proximos, hoyISO, sumarDias, diasEntre,
} from '../ciclo.js';

const mk = (inicios, ciclosEnRango = 'si', excluido = false) =>
  ({ v: 1, inicios, perfil: { ciclosEnRango, excluido } });
// Inicios cada `dur` días: n+1 fechas.
const cadena = (ini, n, dur) => Array.from({ length: n + 1 }, (_, i) => sumarDias(ini, i * dur));

test('fechas: suma, diferencia, bisiesto y cruce de año', () => {
  assert.equal(sumarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(sumarDias('2028-02-28', 2), '2028-03-01');
  assert.equal(sumarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(sumarDias('2026-03-01', -1), '2026-02-28');
  assert.equal(diasEntre('2028-02-28', '2028-03-01'), 2);
  assert.equal(diasEntre('2026-03-05', '2026-03-01'), -4);
  assert.equal(hoyISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('día del ciclo: 1, 7, 8, 19, 20, 32 y 33', () => {
  const datos = mk(['2026-09-03', '2026-10-01']);
  const casos = [[1, 'bajo'], [7, 'bajo'], [8, 'alto'], [19, 'alto'], [20, 'bajo'], [32, 'bajo'], [33, 'retraso']];
  for (const [dia, tipo] of casos) {
    const hoy = sumarDias('2026-10-01', dia - 1);
    assert.deepEqual(estadoDia(datos, hoy, hoy), { fecha: hoy, tipo, diaCiclo: dia }, `día ${dia}`);
  }
});

test('ciclos: duración y rango en 25, 26, 32 y 33', () => {
  const r = (dur) => ciclos(['2026-01-01', sumarDias('2026-01-01', dur)])[0];
  assert.deepEqual(r(26), { inicio: '2026-01-01', fin: '2026-01-27', duracion: 26, enRango: true });
  assert.equal(r(32).enRango, true);
  assert.equal(r(25).enRango, false);
  assert.equal(r(33).enRango, false);
  assert.deepEqual(ciclos(['2026-01-01']), []);
  assert.deepEqual(ciclos([]), []);
});

test('inicios desordenados y repetidos', () => {
  const cs = ciclos(['2026-10-01', '2026-09-03', '2026-10-01']);
  assert.equal(cs.length, 1);
  assert.equal(cs[0].duracion, 28);
  const ev = evaluar(mk(['2026-10-01', '2026-09-03', '2026-10-01']), '2026-10-05');
  assert.equal(ev.ultimoInicio, '2026-10-01');
  assert.equal(ev.aplica, true);
});

test('un ciclo fuera en 12 meses: aplica con aviso; dos: no aplica', () => {
  const uno = mk(['2026-08-01', '2026-08-26', '2026-09-23']); // 25 y 28
  assert.deepEqual(evaluar(uno, '2026-10-01'), {
    aplica: true, motivo: 'ok', aviso: 'un-ciclo-fuera', fueraUltimoAnio: 1, ultimoInicio: '2026-09-23',
  });
  assert.equal(estadoDia(uno, '2026-10-01', '2026-10-01').tipo, 'alto'); // día 9
  const dos = mk(['2026-06-01', '2026-06-26', '2026-07-29', '2026-08-26']); // 25, 33, 28
  const ev = evaluar(dos, '2026-09-01');
  assert.equal(ev.aplica, false);
  assert.equal(ev.motivo, 'fuera-de-rango');
  assert.equal(ev.fueraUltimoAnio, 2);
  assert.equal(estadoDia(dos, '2026-09-01', '2026-09-01').tipo, 'no-aplica');
});

test('un ciclo fuera hace más de 12 meses no cuenta', () => {
  // Ciclo de 25 días que termina el 2025-01-01, seguido de ciclos de 28.
  const inicios = ['2024-12-07', ...cadena('2025-01-01', 20, 28)];
  const hoy = sumarDias(inicios.at(-1), 5);
  assert.ok(diasEntre('2025-01-01', hoy) > 365);
  const ev = evaluar(mk(inicios), hoy);
  assert.equal(ev.fueraUltimoAnio, 0);
  assert.equal(ev.aviso, null);
  assert.equal(ev.aplica, true);
  // Mismo ciclo, pero visto 100 días después de terminar: sí cuenta.
  assert.equal(evaluar(mk(inicios), '2025-04-11').fueraUltimoAnio, 1);
});

test('perfil "no" y excluido: no aplica, aunque falten inicios', () => {
  const no = mk(cadena('2026-06-01', 4, 28), 'no');
  assert.equal(evaluar(no, '2026-10-01').motivo, 'perfil-no');
  assert.equal(estadoDia(no, '2026-10-01', '2026-10-01').tipo, 'no-aplica');
  const exc = mk(cadena('2026-06-01', 4, 28), 'si', true);
  assert.equal(evaluar(exc, '2026-10-01').motivo, 'excluido');
  assert.equal(evaluar(exc, '2026-10-01').aplica, false);
  assert.equal(estadoDia(exc, '2026-10-01', '2026-10-01').tipo, 'no-aplica');
  assert.equal(evaluar(mk([], 'no'), '2026-10-01').motivo, 'perfil-no');
});

test('"no sé": 0, 1 y 2 ciclos completos', () => {
  const hoy = '2026-10-10';
  const ev = (inicios) => evaluar(mk(inicios, 'nose'), hoy);
  assert.equal(ev([]).motivo, 'sin-inicios');
  assert.equal(ev(['2026-09-03']).motivo, 'faltan-ciclos'); // 0 ciclos
  assert.equal(ev(['2026-09-03', '2026-10-01']).motivo, 'faltan-ciclos'); // 1 ciclo
  const dos = ev(['2026-08-06', '2026-09-03', '2026-10-01']); // 2 ciclos de 28
  assert.equal(dos.aplica, true);
  assert.equal(dos.motivo, 'ok');
  // Día 18 del ciclo (con día 38 sería retraso, aunque falten ciclos).
  assert.equal(estadoDia(mk(['2026-09-03'], 'nose'), '2026-09-20', '2026-09-20').tipo, 'sin-datos');
  // 2 ciclos pero uno fuera de rango: siguen faltando datos.
  assert.equal(ev(['2026-08-06', '2026-08-31', '2026-10-01']).motivo, 'faltan-ciclos');
});

test('sin inicios: sin datos', () => {
  const datos = mk([]);
  const ev = evaluar(datos, '2026-10-01');
  assert.deepEqual(ev, {
    aplica: false, motivo: 'sin-inicios', aviso: null, fueraUltimoAnio: 0, ultimoInicio: null,
  });
  assert.deepEqual(estadoDia(datos, '2026-10-01', '2026-10-01'), { fecha: '2026-10-01', tipo: 'sin-datos', diaCiclo: null });
});

test('un solo inicio con perfil "si" ya calcula', () => {
  const datos = mk(['2026-10-01']);
  assert.equal(evaluar(datos, '2026-10-08').aplica, true);
  assert.equal(estadoDia(datos, '2026-10-08', '2026-10-08').tipo, 'alto');
});

test('inicio futuro se ignora', () => {
  const datos = mk(['2026-09-03', '2026-10-01', '2027-01-01']);
  const ev = evaluar(datos, '2026-10-10');
  assert.equal(ev.ultimoInicio, '2026-10-01');
  assert.equal(ev.fueraUltimoAnio, 0);
  assert.equal(estadoDia(datos, '2026-10-10', '2026-10-10').diaCiclo, 10);
  // Solo un inicio futuro: no hay datos.
  assert.equal(evaluar(mk(['2027-01-01']), '2026-10-10').motivo, 'sin-inicios');
});

test('proximos devuelve 8 días consecutivos y respeta n', () => {
  const datos = mk(['2026-09-03', '2026-10-01']);
  const p = proximos(datos, '2026-10-05');
  assert.equal(p.length, 8);
  assert.deepEqual(p.map((d) => d.fecha), Array.from({ length: 8 }, (_, i) => sumarDias('2026-10-05', i)));
  assert.deepEqual(p.map((d) => d.tipo), ['bajo', 'bajo', 'bajo', 'alto', 'alto', 'alto', 'alto', 'alto']);
  assert.equal(proximos(datos, '2026-10-05', 3).length, 3);
});

test('proximos cruza fin de mes, año y 29 de febrero bisiesto', () => {
  const datos = mk(['2028-01-30', '2028-02-27'], 'si');
  const p = proximos(datos, '2028-02-27');
  assert.deepEqual(p.map((d) => d.fecha), [
    '2028-02-27', '2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02', '2028-03-03', '2028-03-04', '2028-03-05',
  ]);
  assert.equal(p[2].diaCiclo, 3);
  const anio = proximos(mk(['2026-12-28']), '2026-12-30');
  assert.equal(anio[2].fecha, '2027-01-01');
  assert.equal(anio[2].diaCiclo, 5);
});

test('retraso: ciclo en curso pasa de 32 días y fechas futuras usan el último inicio', () => {
  const datos = mk(['2026-09-03', '2026-10-01']);
  assert.equal(estadoDia(datos, '2026-11-02', '2026-11-02').tipo, 'retraso');
  // Mañana (día 33) visto desde el día 32.
  assert.equal(estadoDia(datos, '2026-11-02', '2026-11-01').tipo, 'retraso');
});

test('retraso se muestra aunque el método no aplique; día 32 y sin inicios no', () => {
  const ult = '2026-10-01';
  const casos = {
    excluido: mk(['2026-09-03', ult], 'si', true),
    'perfil no': mk(['2026-09-03', ult], 'no'),
    'nose faltan-ciclos': mk(['2026-09-03', ult], 'nose'),
    'fuera-de-rango': mk(['2026-06-01', '2026-06-26', '2026-07-29', ult]), // 25 y 33 y 64
  };
  for (const [nombre, datos] of Object.entries(casos)) {
    for (const dia of [33, 40]) {
      const hoy = sumarDias(ult, dia - 1);
      assert.deepEqual(estadoDia(datos, hoy, hoy), { fecha: hoy, tipo: 'retraso', diaCiclo: dia }, `${nombre} día ${dia}`);
    }
    const d32 = sumarDias(ult, 31);
    assert.equal(estadoDia(datos, d32, d32).tipo, nombre.startsWith('nose') ? 'sin-datos' : 'no-aplica', `${nombre} día 32`);
  }
  assert.equal(evaluar(casos['fuera-de-rango'], sumarDias(ult, 39)).motivo, 'fuera-de-rango');
  // Sin inicios (o solo futuros) no hay retraso.
  for (const datos of [mk([], 'no'), mk([], 'si', true), mk(['2027-01-01'], 'no')]) {
    assert.deepEqual(estadoDia(datos, '2026-12-01', '2026-12-01'), { fecha: '2026-12-01', tipo: 'no-aplica', diaCiclo: null });
  }
  assert.equal(estadoDia(mk([], 'nose'), '2026-12-01', '2026-12-01').tipo, 'sin-datos');
});

test('ventana de 365 días: un ciclo fuera de rango cuenta a 365 días y no a 366', () => {
  const hoy = '2027-06-01';
  // Ciclo de 40 días que termina en `fin`; antes, ciclos normales de 28 días.
  const con = (fin) => mk([...cadena(sumarDias(fin, -40 - 28 * 3), 3, 28), sumarDias(fin, -40), fin], 'si');
  assert.equal(evaluar(con(sumarDias(hoy, -365)), hoy).fueraUltimoAnio, 1);
  assert.equal(evaluar(con(sumarDias(hoy, -366)), hoy).fueraUltimoAnio, 0);
});

test('estadoDia: fecha anterior al primer inicio da sin-datos aunque el método aplique', () => {
  const datos = mk(['2026-09-03', '2026-10-01']);
  assert.equal(evaluar(datos, '2026-10-10').aplica, true);
  assert.deepEqual(estadoDia(datos, '2026-08-01', '2026-10-10'), { fecha: '2026-08-01', tipo: 'sin-datos', diaCiclo: null });
});
