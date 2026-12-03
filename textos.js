// Textos que cambian según quién usa Ritmo. La lógica, el cifrado y las advertencias de salud no dependen del modo.
import { DIAS_REGLA_SIN_RIESGO, DIAS_FIJOS_INI, DIAS_FIJOS_FIN } from './ciclo.js';

export const MODOS = ['mujer', 'hombre'];

// Opciones de la pantalla "¿Quién usa Ritmo?" y de Ajustes.
export const OPCIONES_MODO = [
  ['mujer', 'Soy mujer: llevo mi ciclo'],
  ['hombre', 'Soy hombre: llevo el ciclo de mi pareja'],
];

const MUY_BAJO_REGLA = 'Dale sus bombazos sin miedo: estos días el riesgo es prácticamente cero.';
const MUY_BAJO = 'Dale con tus bombazos. Riesgo muy bajo, pero no es cero.';
const FALTAN = 'Se necesitan 2 ciclos completos seguidos de 26 a 32 días (3 inicios de regla).';

export const TEXTOS = {
  mujer: {
    btnHoy: 'Me vino hoy',
    btnOtro: 'Fue otro día',
    diaTitulo: '¿Qué día te vino?',
    cambiarTitulo: '¿Qué día te vino en realidad?',
    corregirTitulo: '¿Cambiar la fecha?',
    corregirTexto: (vieja, nueva, n) => `Ya tienes anotada una regla el ${vieja}. Entre las dos fechas hay ${n} días, y un ciclo tan corto casi nunca es real. ¿Quieres cambiar esa fecha por el ${nueva}, o es una regla nueva?`,
    qFecha: '¿Qué día empezó tu última regla?',
    qFechaError: 'Elige la fecha en que empezó tu última regla (no puede ser futura).',
    qCiclos: '¿Tus ciclos duran entre 26 y 32 días?',
    qExcl: '¿Parto reciente, lactancia o anticonceptivo hormonal?',
    qExclAyuda: 'Parto en los últimos meses, estás dando pecho, o dejaste pastillas, inyección, implante o DIU hormonal hace menos de 3 meses.',
    excTexto: '¿Tuviste un parto, estás dando pecho o dejaste un anticonceptivo hormonal hace menos de 3 meses?',
    excFalto: '¿Te faltó anotar una regla? Si es así, agrégala en el calendario.',
    avisoCiclo: 'Uno de tus ciclos del último año duró fuera de 26 a 32 días. El método sigue aplicando, pero si pasa otra vez dejará de aplicar.',
    alto: '¡Pilas, mujer! Hoy el pelaíto puede llegar. Que se ponga el condón.',
    muybajoRegla: MUY_BAJO_REGLA,
    muybajo: MUY_BAJO,
    bajo: 'Tranquila, día de los más calmados del ciclo. Ojo: bajo no es cero.',
    retraso: '¿Y la regla, qué xopá, amiga? Pasaron más de 32 días: hazte una prueba.',
    sinAltos: 'En los próximos 7 días no hay días de riesgo alto',
    ventanaPersonal: (n, rango) => `Calculada con tus últimos ${n} ciclos (de ${rango} días).`,
    ventanaGeneral: (n) => `Ventana general. Con 6 ciclos anotados se ajusta a los tuyos (llevas ${n}).`,
    motivo: {
      'sin-inicios': 'Anota el primer día de tu última regla para empezar.',
      'faltan-ciclos': FALTAN,
      'perfil-no': 'Dijiste que tus ciclos no duran siempre entre 26 y 32 días. Usa otro método y consulta a un profesional de salud.',
      excluido: 'Con parto reciente, lactancia o un anticonceptivo hormonal dejado hace poco, los ciclos cambian. Usa otro método y consulta a un profesional de salud.',
      'fuera-de-rango': 'En el último año tuviste más de un ciclo fuera de 26 a 32 días. Usa otro método y consulta a un profesional de salud.',
    },
  },
  hombre: {
    btnHoy: 'Le vino hoy',
    btnOtro: 'Le vino otro día',
    diaTitulo: '¿Qué día le vino?',
    cambiarTitulo: '¿Qué día le vino en realidad?',
    corregirTitulo: '¿Cambiar la fecha?',
    corregirTexto: (vieja, nueva, n) => `Ya tiene anotada una regla el ${vieja}. Entre las dos fechas hay ${n} días, y un ciclo tan corto casi nunca es real. ¿Quieres cambiar esa fecha por el ${nueva}, o es una regla nueva?`,
    qFecha: '¿Qué día empezó su última regla?',
    qFechaError: 'Elige la fecha en que empezó su última regla (no puede ser futura).',
    qCiclos: '¿Sus ciclos duran entre 26 y 32 días?',
    qExcl: '¿Ella tuvo un parto en los últimos meses, está dando pecho o dejó pastillas, inyección, implante o DIU hormonal hace menos de 3 meses?',
    qExclAyuda: '',
    excTexto: '¿Ella tuvo un parto, está dando pecho o dejó un anticonceptivo hormonal hace menos de 3 meses?',
    excFalto: '¿Faltó anotar una regla? Si es así, agrégala en el calendario.',
    avisoCiclo: 'Uno de sus ciclos del último año duró fuera de 26 a 32 días. El método sigue aplicando, pero si pasa otra vez dejará de aplicar.',
    alto: '¡Pilas, fren! Hoy el pelaíto puede llegar. Ponte el condón.',
    muybajoRegla: MUY_BAJO_REGLA,
    muybajo: MUY_BAJO,
    bajo: 'Día tranquilo, pero ojo: bajo no es cero.',
    retraso: '¿Y la regla de ella, qué xopá? Pasaron más de 32 días: que se haga una prueba.',
    sinAltos: 'En los próximos 7 días no hay días de riesgo alto',
    ventanaPersonal: (n, rango) => `Calculada con los últimos ${n} ciclos de ella (de ${rango} días).`,
    ventanaGeneral: (n) => `Ventana general. Con 6 ciclos anotados se ajusta a los de ella (llevas ${n}).`,
    motivo: {
      'sin-inicios': 'Anota el primer día de su última regla para empezar.',
      'faltan-ciclos': FALTAN,
      'perfil-no': 'Dijo que sus ciclos no duran siempre entre 26 y 32 días. Usen otro método y consulten a un profesional de salud.',
      excluido: 'Con parto reciente, lactancia o un anticonceptivo hormonal dejado hace poco, sus ciclos cambian. Usen otro método y consulten a un profesional de salud.',
      'fuera-de-rango': 'En el último año tuvo más de un ciclo fuera de 26 a 32 días. Usen otro método y consulten a un profesional de salud.',
    },
  },
};

// Tablas comunes a los dos modos. LECTOR es lo que leen los lectores de pantalla: "Muy bajo" solo se entiende con la cuenta a la vista.
export const TEXTO_ESTADO = {
  alto: 'Riesgo alto: usa condón',
  muybajo: 'Riesgo muy bajo',
  bajo: 'Riesgo bajo',
  retraso: 'Retraso: considera una prueba de embarazo',
  'sin-datos': 'Faltan datos',
  'no-aplica': 'El método no aplica ahora',
};
export const CORTO = { alto: 'Riesgo alto', muybajo: 'Muy bajo', bajo: 'Riesgo bajo', retraso: 'Retraso', 'sin-datos': 'Faltan datos', 'no-aplica': 'No aplica' };
export const LECTOR = { ...CORTO, muybajo: 'Riesgo muy bajo' };

// Los textos de la tarjeta de Hoy. est = estadoDia de hoy, ev = evaluar, ventana = ciclo.ventana.
export function textosHoy(modo, est, ev, ventana) {
  const t = TEXTOS[modo];
  const detalle = est.tipo === 'alto' ? `${t.alto} Los días ${ventana.ini} a ${ventana.fin} del ciclo tienen riesgo alto.`
    : est.tipo === 'muybajo' ? t[est.diaCiclo <= DIAS_REGLA_SIN_RIESGO ? 'muybajoRegla' : 'muybajo']
    : est.tipo === 'bajo' ? t.bajo
    : est.tipo === 'retraso' ? t.retraso
    : t.motivo[ev.motivo] || ''; // sin-datos y no-aplica: el motivo
  // El retraso se muestra aunque el método no aplique: se explica el motivo debajo.
  const enDiasFijos = est.diaCiclo >= DIAS_FIJOS_INI && est.diaCiclo <= DIAS_FIJOS_FIN;
  const motivo = est.tipo === 'retraso' && !ev.aplica ? 'El método no aplica ahora. ' + (t.motivo[ev.motivo] || '')
    : est.tipo === 'bajo' && enDiasFijos ? 'Este día puede ser fértil según el Método de Días Fijos.' : '';
  const rango = ventana.corto === ventana.largo ? `${ventana.corto}` : `${ventana.corto} a ${ventana.largo}`;
  return {
    estado: TEXTO_ESTADO[est.tipo],
    detalle,
    motivo,
    ventana: ventana.personal ? t.ventanaPersonal(ventana.ciclos, rango) : t.ventanaGeneral(ventana.ciclos),
  };
}
