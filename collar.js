// El collar de cuentas de la pantalla Hoy: un ciclo de 32 días en círculo, una cuenta por día.
// Es solo dibujo (aria-hidden): el estado y el día ya se dicen en texto en la tarjeta.
import { MAX_CICLO, tipoDiaCiclo } from './ciclo.js';

const NS = 'http://www.w3.org/2000/svg';

const svgEl = (tag, attrs) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

// diaCiclo: día de hoy en el ciclo (o null). activo: false pinta todas las cuentas en neutro.
// ventana: { ini, fin } de riesgo alto (ciclo.ventana). muyBajo: { hastaIni, desde } (ciclo.diasMuyBajo).
let serie = 0; // cada collar numera sus degradados: con dos collares en la página, ids repetidos apuntan al oculto

export function collar(diaCiclo, activo, ventana, muyBajo) {
  const k = ++serie;
  const svg = svgEl('svg', { viewBox: '0 0 200 200', class: 'collar', 'aria-hidden': 'true', focusable: 'false' });
  // Arcilla: cada cuenta rellena tiene luz arriba a la izquierda y sombra abajo. Los colores de cada
  // parada los pone el CSS (clases p-<tipo>), así siguen la paleta y el modo oscuro.
  const defs = svgEl('defs', {});
  for (const t of ['regla', 'alto', 'muybajo', 'bajo', 'apagada']) {
    const g = svgEl('radialGradient', { id: `arcilla-${t}-${k}`, cx: '35%', cy: '30%', r: '75%' });
    for (const [offset, parte] of [['0%', 'luz'], ['55%', 'base'], ['100%', 'sombra']]) {
      g.append(svgEl('stop', { offset, class: `p-${t} ${parte}` }));
    }
    defs.append(g);
  }
  svg.append(defs);
  for (let d = 1; d <= MAX_CICLO; d++) {
    const a = ((d - 1) / MAX_CICLO) * 2 * Math.PI - Math.PI / 2; // día 1 arriba, en sentido horario
    const nivel = tipoDiaCiclo(d, ventana, muyBajo);
    // El día 1 se pinta como regla solo si no cae en la ventana de riesgo alto.
    const tipo = !activo ? 'apagada' : d === 1 && nivel !== 'alto' ? 'regla' : nivel;
    const paso = diaCiclo == null ? '' : d < diaCiclo ? ' pasada' : d === diaCiclo ? ' hoy' : '';
    const cuenta = svgEl('circle', {
      cx: (100 + 84 * Math.cos(a)).toFixed(2),
      cy: (100 + 84 * Math.sin(a)).toFixed(2),
      r: d === diaCiclo ? 9 : nivel === 'alto' ? 6.5 : nivel === 'muybajo' ? 4.5 : 3.5, // el tamaño también distingue los niveles
      class: `cuenta ${tipo}${paso}`,
    });
    // El CSS pone el color plano; el degradado propio va por CSSOM (la CSP lo permite, el atributo style no).
    if (paso) cuenta.style.setProperty('fill', `url(#arcilla-${tipo}-${k})`);
    svg.append(cuenta);
  }
  if (diaCiclo != null) {
    svg.append(svgEl('text', { x: 100, y: 78, class: 'collar-dia' }));
    svg.lastChild.textContent = 'día';
    svg.append(svgEl('text', { x: 100, y: 128, class: 'collar-n' }));
    svg.lastChild.textContent = String(diaCiclo);
  }
  return svg;
}
