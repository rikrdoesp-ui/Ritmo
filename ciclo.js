// Lógica pura del calendario del ciclo. Sin DOM, sin red, sin almacenamiento.
// Decisión de Ricardo (1-dic-2026): riesgo alto en los días 11 a 17, más corto que el método estudiado (8 a 19).
export const MIN_CICLO = 26, MAX_CICLO = 32, FERTIL_INI = 11, FERTIL_FIN = 17;
export const DIAS_REGLA_SIN_RIESGO = 5; // días 1 a 5: riesgo prácticamente cero (decisión de Ricardo, 1-dic-2026)
export const DIAS_FIJOS_INI = 8, DIAS_FIJOS_FIN = 19; // ventana del Método de Días Fijos, solo como referencia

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

// Ciclos fuera de rango que el inicio `iso` cierra (con el anterior) o parte (con el siguiente).
// null si no hay ninguno o `iso` no es un inicio válido (<= hoy). `falto`: alguno dura más de MAX_CICLO.
export function cicloFuera(datos, hoy, iso) {
  const ini = limpios(datos.inicios).filter((f) => f <= hoy);
  if (!ini.includes(iso)) return null;
  const fuera = ciclos(ini).filter((c) => (c.fin === iso || c.inicio === iso) && !c.enRango);
  return fuera.length ? { falto: fuera.some((c) => c.duracion > MAX_CICLO) } : null;
}

// Pregunta por parto/lactancia/hormonal aún sin responder para `iso` (por defecto, el último inicio <= hoy).
export function preguntaPendiente(datos, hoy, iso) {
  const { excluido, revisado } = datos.perfil;
  if (excluido) return null;
  iso ??= limpios(datos.inicios).filter((f) => f <= hoy).at(-1);
  if (iso === undefined || revisado === iso) return null;
  return cicloFuera(datos, hoy, iso);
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

// Ventana de riesgo alto. Decisión de Ricardo (1-dic-2026): con 6 o más ciclos completos del último año
// se ajusta a la usuaria (método del calendario: más corto - 18, más largo - 11); si no, la fija 11-17.
const CICLOS_MIN_VENTANA = 6;
export function ventana(datos, hoy) {
  const ini = limpios(datos.inicios).filter((f) => f <= hoy);
  const duraciones = ciclos(ini).filter((c) => diasEntre(c.fin, hoy) <= VENTANA_DIAS).map((c) => c.duracion);
  const fija = { ini: FERTIL_INI, fin: FERTIL_FIN, personal: false, ciclos: duraciones.length, corto: null, largo: null };
  if (duraciones.length < CICLOS_MIN_VENTANA) return fija;
  const corto = Math.min(...duraciones);
  const largo = Math.max(...duraciones);
  const v = { ini: Math.max(corto - 18, 1), fin: Math.min(largo - 11, MAX_CICLO) };
  return v.ini > v.fin ? fija : { ...v, personal: true, ciclos: duraciones.length, corto, largo };
}

// Riesgo muy bajo (decisión de Ricardo, 1-dic-2026): días 1 a hastaIni, y de desde a 32, fuera de la ventana alta.
// desde = (ciclo más corto de la ventana personal, o 26 si es general) - 7.
export function diasMuyBajo(datos, hoy) {
  const v = ventana(datos, hoy);
  return { hastaIni: 8, desde: (v.personal ? v.corto : MIN_CICLO) - 7 };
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
  const v = ventana(datos, hoy);
  const m = diasMuyBajo(datos, hoy);
  const tipo = diaCiclo >= v.ini && diaCiclo <= v.fin ? 'alto'
    : diaCiclo <= m.hastaIni || diaCiclo >= m.desde ? 'muybajo' : 'bajo'; // diaCiclo <= 32 aquí
  return { fecha, tipo, diaCiclo };
}

export function proximos(datos, hoy, n = 8) {
  return Array.from({ length: n }, (_, i) => estadoDia(datos, sumarDias(hoy, i), hoy));
}
