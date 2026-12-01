// Lógica pura del Método de Días Fijos. Sin DOM, sin red, sin almacenamiento.
export const MIN_CICLO = 26, MAX_CICLO = 32, FERTIL_INI = 8, FERTIL_FIN = 19;

const MS_DIA = 86400000;
const VENTANA_DIAS = 365; // "12 meses" se mide en 365 días, sin ajuste por bisiesto

const aUTC = (iso) => {
  const [a, m, d] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
};

export function hoyISO(fecha = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${p(fecha.getMonth() + 1)}-${p(fecha.getDate())}`;
}

export function sumarDias(iso, n) {
  return new Date(aUTC(iso) + n * MS_DIA).toISOString().slice(0, 10);
}

export function diasEntre(isoA, isoB) {
  return Math.round((aUTC(isoB) - aUTC(isoA)) / MS_DIA);
}

// Ordena y quita repetidos (YYYY-MM-DD ordena como texto).
const limpios = (inicios) => [...new Set(inicios)].sort();

export function ciclos(inicios) {
  const ini = limpios(inicios);
  const salida = [];
  for (let i = 1; i < ini.length; i++) {
    const duracion = diasEntre(ini[i - 1], ini[i]);
    salida.push({
      inicio: ini[i - 1],
      fin: ini[i],
      duracion,
      enRango: duracion >= MIN_CICLO && duracion <= MAX_CICLO,
    });
  }
  return salida;
}

export function evaluar(datos, hoy) {
  const ini = limpios(datos.inicios).filter((f) => f <= hoy); // inicios futuros se ignoran
  const ultimoInicio = ini.length ? ini[ini.length - 1] : null;
  const cs = ciclos(ini);
  // Un ciclo cuenta si terminó dentro de los últimos 365 días.
  const fueraUltimoAnio = cs.filter((c) => !c.enRango && diasEntre(c.fin, hoy) <= VENTANA_DIAS).length;
  const res = (aplica, motivo, aviso = null) => ({ aplica, motivo, aviso, fueraUltimoAnio, ultimoInicio });

  // Perfil y exclusión mandan sobre la falta de datos: no aplica aunque no haya inicios.
  if (datos.perfil.excluido) return res(false, 'excluido');
  if (datos.perfil.ciclosEnRango === 'no') return res(false, 'perfil-no');
  if (!ini.length) return res(false, 'sin-inicios');
  // 'nose': los 2 últimos ciclos completos deben estar en rango; si no, siguen faltando datos.
  if (datos.perfil.ciclosEnRango === 'nose') {
    const ult = cs.slice(-2);
    if (ult.length < 2 || !ult.every((c) => c.enRango)) return res(false, 'faltan-ciclos');
  }
  if (fueraUltimoAnio > 1) return res(false, 'fuera-de-rango');
  return res(true, 'ok', fueraUltimoAnio === 1 ? 'un-ciclo-fuera' : null);
}

export function estadoDia(datos, fecha, hoy) {
  // Último inicio <= fecha, entre los válidos (<= hoy). Fecha anterior al primer inicio: sin día de ciclo.
  const previos = limpios(datos.inicios).filter((f) => f <= hoy && f <= fecha);
  const diaCiclo = previos.length ? diasEntre(previos[previos.length - 1], fecha) + 1 : null;
  // El retraso se muestra aunque el método no aplique (null > 32 es false).
  if (diaCiclo > MAX_CICLO) return { fecha, tipo: 'retraso', diaCiclo };
  const ev = evaluar(datos, hoy);
  if (!ev.aplica) {
    const falta = ev.motivo === 'sin-inicios' || ev.motivo === 'faltan-ciclos';
    return { fecha, tipo: falta ? 'sin-datos' : 'no-aplica', diaCiclo: null };
  }
  if (diaCiclo === null) return { fecha, tipo: 'sin-datos', diaCiclo: null };
  const tipo = diaCiclo >= FERTIL_INI && diaCiclo <= FERTIL_FIN ? 'alto' : 'bajo';
  return { fecha, tipo, diaCiclo };
}

export function proximos(datos, hoy, n = 8) {
  return Array.from({ length: n }, (_, i) => estadoDia(datos, sumarDias(hoy, i), hoy));
}
