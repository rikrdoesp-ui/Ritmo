import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ciclos, evaluar, estadoDia, proximos, hoyISO, sumarDias, diasEntre, preguntaPendiente, ventana, diasMuyBajo, inicioCercano, anotar, tipoDiaCiclo, validos,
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

test('día del ciclo: 1, 10, 11, 17, 18, 32 y 33', () => {
  const datos = mk(['2026-09-03', '2026-10-01']);
  const casos = [[1, 'muybajo'], [8, 'muybajo'], [9, 'bajo'], [10, 'bajo'], [11, 'alto'], [17, 'alto'], [18, 'bajo'], [19, 'muybajo'], [32, 'muybajo'], [33, 'retraso']];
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
  assert.equal(estadoDia(uno, '2026-10-01', '2026-10-01').tipo, 'bajo'); // día 9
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
  assert.equal(evaluar(datos, '2026-10-11').aplica, true);
  assert.equal(estadoDia(datos, '2026-10-11', '2026-10-11').tipo, 'alto');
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
  assert.deepEqual(p.map((d) => d.tipo), ['muybajo', 'muybajo', 'muybajo', 'muybajo', 'bajo', 'bajo', 'alto', 'alto']);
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

test('preguntaPendiente: ciclo cerrado fuera de rango', () => {
  const hoy = '2026-12-31';
  assert.deepEqual(preguntaPendiente(mk(['2026-10-01', sumarDias('2026-10-01', 25)]), hoy), { falto: false });
  assert.deepEqual(preguntaPendiente(mk(['2026-10-01', sumarDias('2026-10-01', 45)]), hoy), { falto: true });
  assert.equal(preguntaPendiente(mk(['2026-10-01', sumarDias('2026-10-01', 29)]), hoy), null);
});

test('preguntaPendiente: inicio insertado en medio, con iso explícito', () => {
  const hoy = '2026-12-31';
  const a = '2026-08-01';
  assert.equal(preguntaPendiente(mk([a, sumarDias(a, 29), sumarDias(a, 61)]), hoy, sumarDias(a, 29)), null); // 29 + 32
  assert.deepEqual(preguntaPendiente(mk([a, sumarDias(a, 20), sumarDias(a, 61)]), hoy, sumarDias(a, 20)), { falto: true }); // 20 + 41
  assert.equal(preguntaPendiente(mk([a, sumarDias(a, 20)]), hoy, '2026-09-09'), null); // iso que no está en la lista
});

test('preguntaPendiente: excluido, revisado, sin inicios', () => {
  const hoy = '2026-12-31';
  const fin = sumarDias('2026-10-01', 45);
  assert.equal(preguntaPendiente(mk(['2026-10-01', fin], 'si', true), hoy), null);
  const con = (revisado) => ({ ...mk(['2026-10-01', fin]), perfil: { ciclosEnRango: 'si', excluido: false, revisado } });
  assert.equal(preguntaPendiente(con(fin), hoy), null);
  assert.deepEqual(preguntaPendiente(con('2026-10-01'), hoy), { falto: true });
  assert.equal(preguntaPendiente(mk([]), hoy), null);
});

// Inicios con las duraciones dadas, terminando en `fin`.
const conDuraciones = (fin, durs) => {
  const ini = [fin];
  for (const d of [...durs].reverse()) ini.unshift(sumarDias(ini[0], -d));
  return ini;
};
const HOY = '2026-12-01';

test('ventana: con 5 ciclos es la fija 11-17', () => {
  const v = ventana(mk(conDuraciones('2026-11-20', [28, 28, 28, 28, 28])), HOY);
  assert.deepEqual(v, { ini: 11, fin: 17, personal: false, ciclos: 5, corto: null, largo: null });
});

test('ventana: 6 ciclos de 28 dan 10-17; de 27 a 30 dan 9-19', () => {
  const v = ventana(mk(conDuraciones('2026-11-20', [28, 28, 28, 28, 28, 28])), HOY);
  assert.deepEqual(v, { ini: 10, fin: 17, personal: true, ciclos: 6, corto: 28, largo: 28 });
  const w = ventana(mk(conDuraciones('2026-11-20', [27, 28, 29, 30, 27, 30])), HOY);
  assert.deepEqual([w.ini, w.fin, w.corto, w.largo], [9, 19, 27, 30]);
});

test('ventana: un ciclo de 25 entre ciclos de 28 baja el inicio a 7', () => {
  const v = ventana(mk(conDuraciones('2026-11-20', [28, 25, 28, 28, 28, 28])), HOY);
  assert.deepEqual([v.ini, v.fin, v.personal], [7, 17, true]);
});

test('ventana: ciclos que terminaron hace más de 365 días y futuros no cuentan', () => {
  // 6 ciclos, pero el más antiguo termina hace 366 días: quedan 5.
  const fin = sumarDias(HOY, -366);
  const viejos = conDuraciones(fin, [28]);
  const recientes = cadena(sumarDias(fin, 28), 5, 28).filter((f) => f <= HOY);
  assert.equal(ventana(mk([...viejos, ...recientes.slice(1)]), HOY).ciclos, 5);
  // Un inicio futuro se ignora.
  const seis = conDuraciones('2026-11-20', [28, 28, 28, 28, 28, 28]);
  assert.equal(ventana(mk([...seis, '2027-01-01']), HOY).ciclos, 6);
});

test('ventana: se acota a 1 y a 32, y si queda invertida usa la fija', () => {
  const corto = ventana(mk(conDuraciones('2026-11-20', [10, 10, 10, 10, 10, 10])), HOY); // 10-18 -> ini 1, fin 1 negativo
  assert.deepEqual([corto.ini, corto.fin, corto.personal], [11, 17, false]);
  const largo = ventana(mk(conDuraciones('2026-11-20', [30, 30, 30, 30, 30, 60])), HOY); // 12 a 49 -> fin 32
  assert.deepEqual([largo.ini, largo.fin], [12, 32]);
});

test('estadoDia: día 10 es alto con ventana 10-17 y bajo con la fija', () => {
  const dia10 = (datos, hoy) => estadoDia(datos, sumarDias(datos.inicios.at(-1), 9), hoy).tipo;
  const seis = mk(conDuraciones('2026-11-20', [28, 28, 28, 28, 28, 28]));
  assert.equal(dia10(seis, sumarDias('2026-11-20', 9)), 'alto');
  const cinco = mk(conDuraciones('2026-11-20', [28, 28, 28, 28, 28]));
  assert.equal(dia10(cinco, sumarDias('2026-11-20', 9)), 'bajo');
});

// Tipos de los días 1 a 33 de un ciclo que empieza en `ini`, evaluados con hoy = ese día.
const tiposCiclo = (datos, ini, dias) => dias.map((d) => { const f = sumarDias(ini, d - 1); return estadoDia(datos, f, f).tipo; });

test('riesgo muy bajo: ventana general, días 1-8 y 19-32', () => {
  const datos = mk(['2026-09-03', '2026-10-01']);
  const rango = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const t = (a, b) => tiposCiclo(datos, '2026-10-01', rango(a, b));
  assert.deepEqual(t(1, 8), Array(8).fill('muybajo'));
  assert.deepEqual(t(9, 10), ['bajo', 'bajo']);
  assert.deepEqual(t(11, 17), Array(7).fill('alto'));
  assert.deepEqual(t(18, 18), ['bajo']);
  assert.deepEqual(t(19, 32), Array(14).fill('muybajo'));
  assert.deepEqual(t(33, 33), ['retraso']);
  assert.deepEqual(diasMuyBajo(datos, '2026-10-01'), { hastaIni: 8, desde: 19 });
});

test('riesgo muy bajo: ventana personal usa el ciclo más corto menos 7', () => {
  const datos = mk(conDuraciones('2026-11-20', [28, 28, 28, 28, 28, 28])); // ventana 10-17
  const ini = datos.inicios.at(-1);
  const hoy = (d) => sumarDias(ini, d - 1);
  const tipo = (d) => estadoDia(datos, hoy(d), hoy(d)).tipo;
  assert.deepEqual(diasMuyBajo(datos, hoy(1)), { hastaIni: 8, desde: 21 });
  assert.deepEqual([8, 9, 10, 20, 21].map(tipo), ['muybajo', 'bajo', 'alto', 'bajo', 'muybajo']);
});

test('riesgo muy bajo: si la ventana empieza en 7, los días 7 y 8 son altos', () => {
  const datos = mk(conDuraciones('2026-11-20', [28, 25, 28, 28, 28, 28])); // ventana 7-17
  const ini = datos.inicios.at(-1);
  const tipo = (d) => { const f = sumarDias(ini, d - 1); return estadoDia(datos, f, f).tipo; };
  assert.deepEqual([6, 7, 8, 17, 18].map(tipo), ['muybajo', 'alto', 'alto', 'alto', 'muybajo']);
});

test('riesgo muy bajo: perfil "no" o excluido siguen en no-aplica', () => {
  const base = ['2026-09-03', '2026-10-01'];
  assert.equal(estadoDia(mk(base, 'no'), '2026-10-03', '2026-10-03').tipo, 'no-aplica');
  const excl = { ...mk(base), perfil: { ciclosEnRango: 'si', excluido: true } };
  assert.equal(estadoDia(excl, '2026-10-03', '2026-10-03').tipo, 'no-aplica');
});

test('inicioCercano: la fecha anotada más cercana a menos de 20 días', () => {
  assert.equal(inicioCercano([], '2026-11-24'), null);
  assert.equal(inicioCercano(['2026-11-10'], '2026-11-24'), '2026-11-10');
  assert.equal(inicioCercano(['2026-11-24'], '2026-11-10'), '2026-11-24'); // también hacia adelante
  assert.equal(inicioCercano(['2026-11-10'], '2026-11-29'), '2026-11-10'); // 19 días
  assert.equal(inicioCercano(['2026-11-10'], '2026-11-30'), null); // 20 días
  assert.equal(inicioCercano(['2026-11-10'], '2026-12-20'), null);
  assert.equal(inicioCercano(['2026-10-20', '2026-11-10'], '2026-11-02'), '2026-11-10'); // 8 contra 13
  assert.equal(inicioCercano(['2026-11-10'], '2026-11-10'), null);
});

test('anotar: futura, inválida, duplicada y tope', () => {
  const ini = ['2026-10-01'];
  assert.deepEqual(anotar(ini, '2026-11-06', '2026-11-05'), { error: 'Elige una fecha que no sea futura.' });
  assert.ok(anotar(ini, '2026-02-30', '2026-11-05').error);
  assert.ok(anotar(ini, '', '2026-11-05').error);
  assert.deepEqual(anotar(ini, '2026-10-01', '2026-11-05'), { error: 'Ya anotaste ese día.' });
  assert.match(anotar(ini, '2026-11-01', '2026-11-05', { max: 1 }).error, /demasiados/);
  assert.deepEqual(ini, ['2026-10-01'], 'no toca el arreglo recibido');
});

test('anotar: cercana pide confirmar, nueva y reemplaza guardan', () => {
  const ini = ['2026-10-01'];
  assert.deepEqual(anotar(ini, '2026-10-15', '2026-11-05'), { cercano: '2026-10-01' });
  assert.deepEqual(anotar(ini, '2026-10-15', '2026-11-05', { nueva: true }), { inicios: ['2026-10-01', '2026-10-15'] });
  assert.deepEqual(anotar(ini, '2026-10-15', '2026-11-05', { reemplaza: '2026-10-01' }), { inicios: ['2026-10-15'] });
  // Reemplazar por la misma fecha no cuenta como duplicada.
  assert.deepEqual(anotar(ini, '2026-10-01', '2026-11-05', { reemplaza: '2026-10-01' }), { inicios: ['2026-10-01'] });
  // Lejana: se guarda ordenada sin preguntar.
  assert.deepEqual(anotar(ini, '2026-11-02', '2026-11-05'), { inicios: ['2026-10-01', '2026-11-02'] });
});

test('tipoDiaCiclo: el día 1 puede ser alto si la ventana empieza en 1', () => {
  const m = { hastaIni: 8, desde: 19 };
  assert.equal(tipoDiaCiclo(1, { ini: 1, fin: 10 }, m), 'alto');
  assert.equal(tipoDiaCiclo(1, { ini: 11, fin: 17 }, m), 'muybajo');
  assert.equal(tipoDiaCiclo(9, { ini: 11, fin: 17 }, m), 'bajo');
  assert.equal(tipoDiaCiclo(14, { ini: 11, fin: 17 }, m), 'alto');
});

test('validos: ordena, quita repetidos e ignora los futuros', () => {
  assert.deepEqual(validos(['2026-11-01', '2026-10-01', '2026-10-01', '2027-01-01'], '2026-12-01'), ['2026-10-01', '2026-11-01']);
});
