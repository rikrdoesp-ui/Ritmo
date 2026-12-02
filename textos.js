// Textos que cambian según quién usa Ritmo. La lógica, el cifrado y las advertencias de salud no dependen del modo.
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
    sinDatos: 'Todavía no sé nada de ti. Anota tu regla.',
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
    sinDatos: 'Todavía no sé nada de ella. Anota su regla.',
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
