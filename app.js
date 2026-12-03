// Interfaz de Ritmo. La lógica del método vive en ciclo.js y el cifrado en almacen.js.
import * as ciclo from './ciclo.js';
import * as almacen from './almacen.js';
import { collar } from './collar.js';
import { TEXTOS, OPCIONES_MODO, TEXTO_ESTADO, LECTOR, textosHoy } from './textos.js';

// Anti-clickjacking: GitHub Pages no permite la cabecera, así que en un marco no se muestra ni arranca.
const enMarco = window.top !== window.self;
if (enMarco) document.documentElement.hidden = true;

const $ = (id) => document.getElementById(id);
const PANTALLAS = ['bienvenida', 'modo', 'pin', 'codigo', 'preguntas', 'bloqueo', 'hoy', 'calendario', 'ajustes', 'error'];
const TITULOS = { hoy: 'Hoy', calendario: 'Calendario', ajustes: 'Ajustes' };
const LS_VISTO = 'ritmo-bienvenida';
const LS_INTENTOS = 'ritmo-intentos';
const BLOQUEO_MS = 5 * 60 * 1000;
const RE_PIN = /^\d{6,8}$/;

const state = { datos: null, hoy: null, mes: null, ocultoDesde: null, modo: null }; // modo: el elegido antes de que haya datos
// Textos según quién usa Ritmo: el perfil guardado, o lo elegido en pantalla, o mujer.
const modoActual = () => state.datos?.perfil.modo ?? state.modo ?? 'mujer';
const t = (clave) => TEXTOS[modoActual()][clave];
const vacio = (modo) => ({ v: 1, inicios: [], perfil: { ciclosEnRango: 'nose', excluido: false, modo } });
let temporizadorOculto = null;
let confirmarTexto = '';

const el = (tag, cls, texto) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto != null) e.textContent = texto;
  return e;
};
const pad = (n) => String(n).padStart(2, '0');
const fecha = (iso, op) => new Date(iso + 'T00:00:00Z').toLocaleDateString('es', { ...op, timeZone: 'UTC' });
const fmtLarga = (iso) => fecha(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtCorta = (iso) => fecha(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function ls(op, clave, valor) {
  try {
    if (op === 'get') return localStorage.getItem(clave);
    if (op === 'set') localStorage.setItem(clave, valor);
    else localStorage.removeItem(clave);
  } catch { /* sin almacenamiento local: la app funciona igual */ }
  return null;
}

function msg(texto) { $('msg').textContent = texto || ''; }
function msgVisible(texto) { msg(texto); $('msg').scrollIntoView({ block: 'nearest' }); }

// Marca el campo con error, lo asocia al mensaje y le da el foco.
function fallo(campo, err, texto) {
  err.textContent = texto;
  campo.setAttribute('aria-invalid', 'true');
  campo.focus();
}
function limpiarInvalidos() {
  for (const e of document.querySelectorAll('[aria-invalid]')) e.removeAttribute('aria-invalid');
}
const quitarInvalido = (e) => e.target.removeAttribute?.('aria-invalid');
document.addEventListener('input', quitarInvalido);
document.addEventListener('change', quitarInvalido);

function mostrar(nombre) {
  msg('');
  for (const p of PANTALLAS) $('p-' + p).hidden = p !== nombre;
  $('nav').hidden = !TITULOS[nombre];
  for (const b of document.querySelectorAll('#nav button')) {
    if (b.dataset.ir === nombre) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  document.title = (TITULOS[nombre] ? TITULOS[nombre] + ' · ' : '') + 'Ritmo';
  // En el bloqueo lo único que se hace es escribir el PIN: el foco va directo al campo.
  (nombre === 'bloqueo' ? $('pin-bloqueo') : $('p-' + nombre).querySelector('h1')).focus();
  window.scrollTo(0, 0);
}

// ---- Perfil (preguntas y ajustes) ----
function radios(cont, name, leyenda, ayuda, opciones, valor) {
  const fs = el('fieldset', 'grupo');
  fs.append(el('legend', null, leyenda));
  if (ayuda) {
    const p = el('p', 'ayuda', ayuda);
    p.id = name + '-ayuda';
    fs.setAttribute('aria-describedby', p.id);
    fs.append(p);
  }
  for (const [v, texto] of opciones) {
    const l = el('label', 'opcion');
    const i = document.createElement('input');
    i.type = 'radio'; i.name = name; i.value = v; i.checked = v === valor;
    if (!fs.querySelector('input')) i.required = true;
    l.append(i, el('span', null, texto));
    fs.append(l);
  }
  cont.append(fs);
}

function pintarPerfil(cont, pref, perfil) {
  cont.replaceChildren();
  radios(cont, pref + '-ciclos', t('qCiclos'),
    'Cuenta desde el primer día de una regla hasta el día anterior a la siguiente.',
    [['si', 'Sí'], ['no', 'No'], ['nose', 'No sé']], perfil && perfil.ciclosEnRango);
  radios(cont, pref + '-excl', t('qExcl'), t('qExclAyuda'),
    [['si', 'Sí'], ['no', 'No']], perfil ? (perfil.excluido ? 'si' : 'no') : undefined);
}

function leerPerfil(cont, pref) {
  const c = cont.querySelector(`input[name="${pref}-ciclos"]:checked`);
  const x = cont.querySelector(`input[name="${pref}-excl"]:checked`);
  return c && x ? { ciclosEnRango: c.value, excluido: x.value === 'si' } : null;
}

// Primer radio del primer grupo sin responder (para dar el foco al fallar).
function primerSinResponder(cont, pref) {
  for (const g of ['ciclos', 'excl']) {
    if (!cont.querySelector(`input[name="${pref}-${g}"]:checked`)) return cont.querySelector(`input[name="${pref}-${g}"]`);
  }
  return null;
}

// ---- Guardado ----
// Toda escritura pasa por almacen.actualizar: el cambio se aplica sobre lo que hay en el disco (otra pestaña pudo escribir).
// `cambiar` recibe los datos del disco y devuelve los nuevos; puede lanzar { rechazo: texto } para no guardar sin avisar de más.
async function persistir(cambiar) {
  try {
    const nuevo = await almacen.actualizar(cambiar);
    if (!state.datos) return false; // se bloqueó mientras guardaba
    state.datos = nuevo;
    return true;
  } catch (ex) {
    if (state.datos && !ex?.rechazo) msg('No se pudo guardar. Intenta de nuevo.');
    return false;
  }
}

// ---- Render ----
// Una cuenta por estado (el CSS le da forma y tamaño); los lectores de pantalla no la leen.
const cuentaEl = (tipo) => {
  const caja = el('span', 'cu-caja');
  caja.setAttribute('aria-hidden', 'true');
  caja.append(el('span', 'cu ' + tipo));
  return caja;
};
let collarAnimado = false; // el escalonado de las cuentas ocurre solo una vez por carga de página

function renderHoy() {
  const { datos, hoy } = state;
  const ev = ciclo.evaluar(datos, hoy);
  const est = ciclo.estadoDia(datos, hoy, hoy);
  $('hoy-fecha').textContent = mayus(fmtLarga(hoy));
  $('tarjeta').className = 'tarjeta estado-' + est.tipo;
  // En retraso el collar va en neutro: lo importante es el aviso, no la ventana de un ciclo ya pasado.
  const v = ciclo.ventana(datos, hoy);
  const svg = collar(est.diaCiclo, ['alto', 'muybajo', 'bajo'].includes(est.tipo), v, ciclo.diasMuyBajo(datos, hoy));
  if (!collarAnimado) {
    collarAnimado = true;
    svg.classList.add('entra');
    const cuentas = svg.querySelectorAll('.cuenta');
    // style.setProperty sí cabe en la CSP (style-src 'self' solo bloquea atributos style en el HTML).
    cuentas.forEach((c, i) => c.style.setProperty('--i', i));
    // Al terminar se quita la clase: ocultar y mostrar Hoy después no repite el movimiento.
    cuentas[cuentas.length - 1].addEventListener('animationend', () => svg.classList.remove('entra'), { once: true });
  }
  $('t-collar').replaceChildren(svg);
  textosModo();
  const tx = textosHoy(modoActual(), est, ev, v);
  $('t-estado').textContent = tx.estado;
  $('t-dia').textContent = est.diaCiclo ? `Día ${est.diaCiclo} del ciclo` : '';
  $('t-detalle').textContent = tx.detalle;
  $('t-motivo').textContent = tx.motivo;
  $('t-ventana').textContent = tx.ventana;
  const av = $('hoy-aviso');
  av.hidden = ev.aviso !== 'un-ciclo-fuera';
  av.textContent = av.hidden ? '' : t('avisoCiclo');
  const sig = ciclo.proximos(datos, hoy, 8).slice(1);
  const ol = $('proximos');
  ol.replaceChildren();
  for (const d of sig) {
    const li = el('li');
    // Lectores: fecha completa y estado; a la vista solo la letra del día, el número y la cuenta.
    li.append(el('span', 'sr', `${fecha(d.fecha, { weekday: 'long', day: 'numeric', month: 'long' })}, ${LECTOR[d.tipo].toLowerCase()}`));
    const letra = el('span', 't-letra', fecha(d.fecha, { weekday: 'narrow' }));
    const num = el('span', 't-num', String(Number(d.fecha.slice(8))));
    letra.setAttribute('aria-hidden', 'true');
    num.setAttribute('aria-hidden', 'true');
    li.append(letra, num, cuentaEl(d.tipo));
    ol.append(li);
  }
  // Resumen: el primer día alto de los 7; "sin días altos" solo si todos son bajos o muy bajos (con retraso o sin datos no se afirma nada).
  const alto = sig.find((d) => d.tipo === 'alto');
  const rs = $('proximos-resumen');
  rs.textContent = alto ? `¡Pilas! Próximo día de riesgo alto: ${fecha(alto.fecha, { weekday: 'long', day: 'numeric' })}`
    : sig.every((d) => d.tipo === 'bajo' || d.tipo === 'muybajo') ? t('sinAltos') : '';
  rs.hidden = !rs.textContent;
}

function renderCalendario() {
  const { datos, hoy } = state;
  const [y, m] = state.mes.split('-').map(Number);
  const titulo = mayus(new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
  $('mes-titulo').textContent = titulo;
  $('cal-caption').textContent = `${titulo}: días con su estado`;
  const desfase = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const limite = ciclo.sumarDias(hoy, 7);
  const tb = $('cal-cuerpo');
  tb.replaceChildren();
  let tr = null;
  for (let i = 0; i < Math.ceil((desfase + dias) / 7) * 7; i++) {
    if (i % 7 === 0) { tr = el('tr'); tb.append(tr); }
    const d = i - desfase + 1;
    const td = el('td');
    if (d >= 1 && d <= dias) {
      const iso = `${y}-${pad(m)}-${pad(d)}`;
      td.append(el('span', 'n', String(d)));
      let tipo = null;
      let marca = null;
      if (datos.inicios.includes(iso)) { tipo = 'inicio'; marca = 'Regla'; }
      else if (iso <= limite && datos.inicios.length && iso >= datos.inicios[0]) {
        const est = ciclo.estadoDia(datos, iso, hoy).tipo;
        if (est !== 'sin-datos' && est !== 'no-aplica') { tipo = est; marca = LECTOR[est]; }
      }
      // La cuenta dice el estado a la vista; el texto queda para lectores de pantalla.
      if (tipo) td.append(cuentaEl(tipo), el('span', 'sr', marca));
      if (iso === hoy) { td.classList.add('hoy'); td.setAttribute('aria-current', 'date'); }
    } else td.classList.add('vacio');
    tr.append(td);
  }
  renderInicios();
}

function renderInicios() {
  const ul = $('lista-inicios');
  ul.replaceChildren();
  const duraciones = new Map(ciclo.ciclos(state.datos.inicios).map((c) => [c.inicio, c]));
  const lista = [...state.datos.inicios].reverse();
  $('sin-inicios').hidden = lista.length > 0;
  for (const iso of lista) {
    const li = el('li');
    const texto = el('span', 'ini-texto');
    texto.append(el('span', 'ini-fecha', mayus(fmtLarga(iso))));
    const c = duraciones.get(iso);
    if (c) texto.append(el('span', 'ini-ciclo', c.enRango ? `Ciclo de ${c.duracion} días` : `Ciclo de ${c.duracion} días (fuera de 26 a 32)`));
    const c2 = el('button', 'btn sec', 'Cambiar');
    c2.type = 'button';
    c2.setAttribute('aria-label', 'Cambiar el inicio del ' + fmtLarga(iso));
    c2.addEventListener('click', () => abrirDia(iso, c2));
    const b = el('button', 'btn sec', 'Borrar');
    b.type = 'button';
    b.setAttribute('aria-label', 'Borrar inicio del ' + fmtLarga(iso));
    b.addEventListener('click', () => borrarInicio(iso));
    li.append(texto, c2, b);
    ul.append(li);
  }
}

// Pone los textos fijos del HTML que cambian con el modo.
function textosModo() {
  $('btn-hoy').textContent = t('btnHoy');
  $('btn-otro').textContent = t('btnOtro');
  $('lbl-fecha-regla').textContent = t('qFecha');
  $('exc-texto').textContent = t('excTexto');
  $('exc-falto').textContent = t('excFalto');
  $('aj-pareja').hidden = modoActual() !== 'hombre';
}

function renderTodo() {
  renderHoy();
  renderCalendario();
  pintarPerfil($('aj-perfil'), 'aj', state.datos.perfil);
  pintarModo($('aj-modo'), 'aj-modo', modoActual());
  $('fecha-regla').max = state.hoy;
  $('dia-fecha').max = state.hoy;
}

function pintarModo(cont, name, valor) {
  cont.replaceChildren();
  radios(cont, name, 'Quién usa Ritmo', null, OPCIONES_MODO, valor);
}

function limpiarPantallas() {
  for (const id of ['proximos', 'cal-cuerpo', 'lista-inicios', 'q-perfil', 'aj-perfil', 'aj-modo', 't-collar']) $(id).replaceChildren();
  for (const id of ['proximos-resumen', 'hoy-fecha', 't-estado', 't-dia', 't-detalle', 't-ventana', 't-motivo','hoy-aviso', 'mes-titulo', 'cal-caption', 'cor-texto', 'conf-texto', 'conf-titulo', 'q-error', 'aj-error', 'dia-error', 'imp-error', 'exp-error', 'conf-error', 'cod-valor', 'cod-error', 'olv-error']) $(id).textContent = '';
  limpiarInvalidos();
  $('tarjeta').className = 'tarjeta';
  $('hoy-aviso').hidden = true;
  $('proximos-resumen').hidden = true;
  for (const id of ['fecha-regla', 'dia-fecha', 'pin1', 'pin2', 'imp-frase', 'imp-archivo', 'exp-frase1', 'exp-frase2', 'conf-campo', 'cod-ultimo', 'olv-codigo', 'olv-pin1', 'olv-pin2']) $(id).value = '';
  for (const d of document.querySelectorAll('dialog')) if (d.open) d.close('');
}

// ---- Acciones ----
// Devuelve { error } o { cercano } o { pregunta: null | { falto } }; quien llama abre la pregunta cuando su diálogo ya cerró.
// La lógica de qué se anota vive en ciclo.anotar; aquí se aplica sobre los datos del disco al guardar.
async function registrarInicio(iso, { reemplaza, nueva } = {}) {
  const { datos, hoy } = state;
  const opc = { reemplaza, max: almacen.MAX_INICIOS };
  const r = ciclo.anotar(datos.inicios, iso, hoy, { ...opc, nueva });
  if (!r.inicios) return r; // { error } o { cercano }: no se guarda
  // En el disco ya no se pregunta por la cercanía (se decidió arriba), pero sí se revisa repetida y tope.
  let rechazo = null;
  const guardado = await persistir((d) => {
    const x = ciclo.anotar(d.inicios, iso, hoy, { ...opc, nueva: true });
    if (!x.inicios) { rechazo = x.error; throw { rechazo }; }
    return { ...d, inicios: x.inicios };
  });
  if (!guardado) return { error: rechazo || 'No se pudo guardar. Intenta de nuevo.' };
  renderTodo();
  const pregunta = ciclo.preguntaPendiente(state.datos, hoy, iso);
  let texto = `${reemplaza ? 'Fecha cambiada' : 'Anotado'}: la regla empezó el ${fmtLarga(iso)}.`;
  if (!pregunta && ciclo.cicloFuera(state.datos, hoy, iso)?.falto) texto += ' ' + t('excFalto');
  texto += ` Hoy: ${TEXTO_ESTADO[ciclo.estadoDia(state.datos, state.hoy, state.hoy).tipo]}.`;
  if (ciclo.evaluar(state.datos, state.hoy).aviso === 'un-ciclo-fuera') texto += ' ' + t('avisoCiclo');
  msg(texto);
  return { pregunta: pregunta && { ...pregunta, iso } };
}

// Pregunta si es la misma regla mal anotada; devuelve 'cambiar', 'nueva' o '' (cancelar o Escape).
function preguntarCorregir(vieja, iso) {
  const d = $('dlg-corregir');
  $('cor-titulo').textContent = t('corregirTitulo');
  $('cor-texto').textContent = t('corregirTexto')(fmtLarga(vieja), fmtLarga(iso), Math.abs(ciclo.diasEntre(vieja, iso)));
  return new Promise((res) => {
    const fin = () => { d.removeEventListener('close', fin); res(d.returnValue); };
    d.addEventListener('close', fin);
    d.returnValue = '';
    d.showModal();
    $('cor-titulo').focus();
  });
}

// El foco vuelve a quien abrió el diálogo; si ya no está en la página (se repintó la lista), al título de la lista.
const volverFoco = (origen) => (origen?.isConnected ? origen : $('h-inicios')).focus();

// Sigue tras registrarInicio: resuelve la duda de la fecha cercana y abre la pregunta de parto si toca.
async function terminarRegistro(r, iso, origen) {
  if (r.cercano) {
    const vieja = r.cercano;
    const opcion = await preguntarCorregir(vieja, iso);
    if (!state.datos) return;
    if (!opcion) { volverFoco(origen); return; }
    r = await registrarInicio(iso, opcion === 'cambiar' ? { reemplaza: vieja } : { nueva: true });
    if (!state.datos) return;
    if (r.error) { msg(r.error); volverFoco(origen); return; }
  }
  if (r.pregunta && state.datos) preguntarExcluido(r.pregunta, origen);
  else volverFoco(origen);
}

// Pregunta si hubo parto, lactancia o anticonceptivo hormonal; al cerrar el foco vuelve a `origen`.
// Solo se cierra con Sí o No (Escape y Atrás no cierran: cancel se anula). El cierre por bloqueo deja la pregunta pendiente.
function preguntarExcluido({ falto, iso }, origen) {
  const d = $('dlg-excluido');
  $('exc-falto').hidden = !falto;
  const fin = async () => {
    d.removeEventListener('close', fin);
    const r = d.returnValue;
    if ((r === 'si' || r === 'no') && state.datos) {
      const guardado = await persistir((datos) => ({ ...datos, perfil: { ...datos.perfil, revisado: iso, ...(r === 'si' && { excluido: true }) } }));
      if (guardado && r === 'si') {
        renderTodo();
        msg(`Respuesta guardada. Hoy: ${TEXTO_ESTADO[ciclo.estadoDia(state.datos, state.hoy, state.hoy).tipo]}.`);
      }
    }
    if (state.datos) volverFoco(origen);
  };
  d.addEventListener('close', fin);
  d.returnValue = '';
  d.showModal();
  $('exc-titulo').focus();
}
$('dlg-excluido').addEventListener('cancel', (e) => e.preventDefault());

async function borrarInicio(iso) {
  const ok = await confirmar({
    titulo: '¿Borrar este inicio?',
    texto: `Se quitará el inicio del ${fmtLarga(iso)}. Los días del calendario se recalculan.`,
    ok: 'Borrar',
  });
  if (!ok) return;
  if (await persistir((d) => ({ ...d, inicios: d.inicios.filter((f) => f !== iso) }))) {
    renderTodo();
    msg('Inicio borrado.');
    $('h-inicios').focus();
  }
}

function confirmar({ titulo, texto, ok, escribir }) {
  const d = $('dlg-confirmar');
  $('conf-titulo').textContent = titulo;
  $('conf-texto').textContent = texto;
  $('conf-ok').textContent = ok;
  $('conf-fila').hidden = !escribir;
  $('conf-campo').value = '';
  $('conf-error').textContent = '';
  $('conf-campo').removeAttribute('aria-invalid');
  confirmarTexto = escribir || '';
  if (escribir) $('conf-etiqueta').textContent = `Escribe ${escribir} para continuar`;
  return new Promise((res) => {
    const fin = () => { d.removeEventListener('close', fin); res(d.returnValue === 'ok'); };
    d.addEventListener('close', fin);
    d.returnValue = '';
    d.showModal();
  });
}

// ---- Código de recuperación ----
let despuesCodigo = null;
// Muestra el código pendiente (si lo hay) y, al confirmarlo, sigue con `sigue`.
function mostrarCodigo(sigue) {
  const c = almacen.codigoPendiente();
  if (!c) { sigue(); return; }
  despuesCodigo = sigue;
  const v = $('cod-valor');
  v.replaceChildren(...c.split('-').map((g, i) => el('span', 'g', i < 4 ? g + '-' : g)));
  $('cod-ultimo').value = '';
  $('cod-error').textContent = '';
  limpiarInvalidos();
  mostrar('codigo');
}

// ---- Bloqueo ----
let intentos = { n: 0, hasta: 0 };
// Se relee en cada envío: otra pestaña pudo sumar intentos o desbloquear.
function cargarIntentos() {
  try {
    const j = JSON.parse(ls('get', LS_INTENTOS));
    if (j && Number.isFinite(j.n) && Number.isFinite(j.hasta)) intentos = { n: j.n, hasta: j.hasta };
  } catch { /* sin contador guardado */ }
}
cargarIntentos();
let cuenta = null;

const restanteMs = () => Math.min(Math.max(intentos.hasta - Date.now(), 0), 3600 * 1000);

function guardarIntentos() {
  if (intentos.n) ls('set', LS_INTENTOS, JSON.stringify(intentos)); else ls('del', LS_INTENTOS);
}

function actualizarEspera() {
  const r = restanteMs();
  const p = $('bloqueo-espera');
  p.hidden = r <= 0;
  $('btn-abrir').disabled = r > 0;
  if (r > 0) p.textContent = `Faltan ${Math.ceil(r / 1000)} s para volver a intentar.`;
  else if (cuenta) { clearInterval(cuenta); cuenta = null; p.textContent = ''; }
}

function iniciarCuenta() {
  actualizarEspera();
  if (!cuenta && restanteMs() > 0) cuenta = setInterval(actualizarEspera, 1000);
}

// Suma un intento fallido (PIN o código comparten contador) y devuelve el texto a mostrar.
function falloIntento(texto) {
  cargarIntentos(); // por si otra pestaña falló mientras tanto
  intentos.n += 1;
  const w = almacen.esperaMs(intentos.n);
  intentos.hasta = w ? Date.now() + w : 0;
  guardarIntentos();
  return w ? `Demasiados intentos. Espera ${Math.ceil(w / 1000)} s.` : texto;
}

function bloquear() {
  almacen.cerrar();
  state.datos = null;
  limpiarPantallas();
  $('pin-bloqueo').value = '';
  $('bloqueo-error').textContent = '';
  mostrar('bloqueo');
  iniciarCuenta();
}

function entrar(pantalla = 'hoy') {
  state.hoy = ciclo.hoyISO();
  state.mes = state.hoy.slice(0, 7);
  if (!state.datos.inicios.length) {
    textosModo();
    pintarPerfil($('q-perfil'), 'q', null); // ninguna respuesta marcada de antemano
    $('fecha-regla').max = state.hoy;
    mostrar('preguntas');
  } else {
    renderTodo();
    mostrar(pantalla);
    const pregunta = ciclo.preguntaPendiente(state.datos, state.hoy);
    if (pregunta) preguntarExcluido({ ...pregunta, iso: ciclo.evaluar(state.datos, state.hoy).ultimoInicio }, pantalla === 'hoy' ? $('btn-hoy') : $('btn-importar'));
  }
}

function refrescarDia() {
  if (!state.datos || !state.hoy || ciclo.hoyISO() === state.hoy) return; // sin hoy: aún en la pantalla del código, entrar() no ha corrido
  state.hoy = ciclo.hoyISO();
  renderTodo();
}

// ---- Eventos ----
$('btn-entendido').addEventListener('click', () => { ls('set', LS_VISTO, '1'); mostrar('modo'); });
for (const b of document.querySelectorAll('#p-modo [data-modo]')) b.addEventListener('click', () => { state.modo = b.dataset.modo; mostrar('pin'); });

$('form-pin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('pin-error');
  const a = $('pin1').value;
  err.textContent = '';
  if (!RE_PIN.test(a)) { fallo($('pin1'), err, 'El PIN debe tener solo números, de 6 a 8 dígitos.'); return; }
  if (a !== $('pin2').value) { fallo($('pin2'), err, 'Los dos PIN no coinciden.'); return; }
  const nuevos = vacio(state.modo ?? 'mujer');
  const boton = e.submitter ?? $('form-pin').querySelector('[type=submit]');
  boton.disabled = true; // un segundo toque no debe crear dos veces
  try { await almacen.crear(a, nuevos); } catch (ex) {
    $('pin1').value = ''; $('pin2').value = '';
    if (ex && ex.message === 'Ya hay datos') { mostrar('bloqueo'); iniciarCuenta(); return; }
    err.textContent = 'No se pudo guardar en este navegador.';
    return;
  } finally {
    boton.disabled = false;
  }
  $('pin1').value = ''; $('pin2').value = '';
  try { navigator.storage?.persist?.()?.catch(() => {}); } catch { /* sin almacenamiento persistente: no pasa nada */ }
  state.datos = nuevos;
  mostrarCodigo(entrar);
});

$('form-codigo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const c = almacen.codigoPendiente();
  const err = $('cod-error');
  err.textContent = '';
  if (c && !almacen.coincideCodigo($('cod-ultimo').value)) {
    fallo($('cod-ultimo'), err, 'No coincide con el código. Revisa lo que anotaste.');
    return;
  }
  try { await almacen.confirmarCodigo(); } catch { fallo($('cod-ultimo'), err, 'No se pudo guardar. Intenta de nuevo.'); return; }
  $('cod-valor').replaceChildren();
  $('cod-ultimo').value = '';
  const sigue = despuesCodigo;
  despuesCodigo = null;
  if (sigue && state.datos) sigue();
});

$('form-preguntas').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('q-error');
  const f = $('fecha-regla').value;
  const perfil = leerPerfil($('q-perfil'), 'q');
  if (!almacen.fechaReal(f) || f > state.hoy) { fallo($('fecha-regla'), err, t('qFechaError')); return; }
  if (!perfil) { fallo(primerSinResponder($('q-perfil'), 'q'), err, 'Responde las dos preguntas.'); return; }
  err.textContent = '';
  const modo = modoActual();
  if (await persistir((d) => ({ ...d, inicios: [f], perfil: { ...perfil, modo } }))) { renderTodo(); mostrar('hoy'); }
});

$('form-bloqueo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('bloqueo-error');
  err.textContent = '';
  cargarIntentos();
  if (restanteMs() > 0) { iniciarCuenta(); return; }
  const pin = $('pin-bloqueo').value;
  if (!RE_PIN.test(pin)) { fallo($('pin-bloqueo'), err, 'El PIN tiene de 6 a 8 dígitos.'); return; }
  $('btn-abrir').disabled = true;
  try {
    state.datos = await almacen.abrir(pin);
    intentos = { n: 0, hasta: 0 };
    guardarIntentos();
    $('pin-bloqueo').value = '';
    mostrarCodigo(entrar); // solo hay código pendiente si se migró un almacén v1
  } catch (ex) {
    $('pin-bloqueo').value = '';
    let texto = 'No se pudieron abrir los datos.';
    if (ex && ex.message === almacen.ERR_PIN) texto = falloIntento('PIN incorrecto.');
    fallo($('pin-bloqueo'), err, texto);
    iniciarCuenta();
  } finally {
    if (restanteMs() <= 0) $('btn-abrir').disabled = false;
  }
});

$('btn-olvide').addEventListener('click', () => {
  $('olv-error').textContent = '';
  limpiarInvalidos();
  $('dlg-olvide').showModal();
});
$('olv-cancelar').addEventListener('click', () => $('dlg-olvide').close(''));
$('olv-borrar').addEventListener('click', () => $('dlg-olvide').close('borrar'));
$('dlg-olvide').addEventListener('close', () => {
  for (const c of ['olv-codigo', 'olv-pin1', 'olv-pin2']) $(c).value = '';
  const r = $('dlg-olvide').returnValue;
  if (r === 'borrar') borrarTodo('Si olvidaste el PIN y no tienes el código, la única salida es borrar todo y empezar de nuevo. Los datos no se pueden recuperar.');
  else if (r !== 'ok' && !state.datos) $('btn-olvide').focus();
});
$('olv-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('olv-error');
  err.textContent = '';
  cargarIntentos();
  if (restanteMs() > 0) { err.textContent = `Faltan ${Math.ceil(restanteMs() / 1000)} s para volver a intentar.`; return; }
  const codigo = $('olv-codigo').value;
  const a = $('olv-pin1').value;
  if (!codigo.trim()) { fallo($('olv-codigo'), err, 'Escribe tu código de recuperación.'); return; }
  if (!RE_PIN.test(a)) { fallo($('olv-pin1'), err, 'El PIN debe tener solo números, de 6 a 8 dígitos.'); return; }
  if (a !== $('olv-pin2').value) { fallo($('olv-pin2'), err, 'Los dos PIN no coinciden.'); return; }
  $('olv-ok').disabled = true;
  try {
    state.datos = await almacen.recuperar(codigo, a);
  } catch (ex) {
    const m = ex && ex.message;
    if (m === almacen.ERR_CODIGO) { fallo($('olv-codigo'), err, falloIntento('Código incorrecto.')); iniciarCuenta(); }
    else if (m === almacen.ERR_CODIGO_FORMATO) fallo($('olv-codigo'), err, 'El código tiene 20 letras y números, por ejemplo ABCD-EFGH-JKMN-PQRS-TVWX.');
    else fallo($('olv-codigo'), err, 'No se pudieron abrir los datos.');
    return;
  } finally {
    $('olv-ok').disabled = false;
  }
  intentos = { n: 0, hasta: 0 };
  guardarIntentos();
  $('dlg-olvide').close('ok');
  $('pin-bloqueo').value = '';
  entrar();
  msgVisible('Entraste con el código de recuperación. Tu PIN nuevo ya funciona.');
});

$('btn-hoy').addEventListener('click', async () => {
  refrescarDia(); // tras la medianoche, state.hoy puede ser el día anterior
  const r = await registrarInicio(state.hoy);
  if (!state.datos) return;
  if (r.error) msg(r.error);
  else await terminarRegistro(r, state.hoy, $('btn-hoy'));
});

// `cambiar`: fecha que se corrige desde la lista de inicios (sin la pregunta de cercanía).
let cambiando = null;
let origenDia = null;
function abrirDia(cambiar, origen) {
  refrescarDia();
  cambiando = cambiar;
  origenDia = origen;
  $('dia-titulo').textContent = t(cambiar ? 'cambiarTitulo' : 'diaTitulo');
  $('dia-fecha').max = state.hoy;
  $('dia-fecha').value = cambiar || '';
  $('dia-error').textContent = '';
  limpiarInvalidos();
  $('dlg-dia').showModal();
}
$('btn-otro').addEventListener('click', () => abrirDia(null, $('btn-otro')));
$('dia-cancelar').addEventListener('click', () => $('dlg-dia').close(''));
$('dia-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  refrescarDia();
  const iso = $('dia-fecha').value;
  const r = await registrarInicio(iso, cambiando ? { reemplaza: cambiando } : {});
  if (r.error) { if (state.datos) fallo($('dia-fecha'), $('dia-error'), r.error); return; }
  $('dlg-dia').close('ok');
  if (state.datos) await terminarRegistro(r, iso, origenDia);
});

$('cor-cambiar').addEventListener('click', () => $('dlg-corregir').close('cambiar'));
$('cor-nueva').addEventListener('click', () => $('dlg-corregir').close('nueva'));
$('cor-cancelar').addEventListener('click', () => $('dlg-corregir').close(''));
$('exc-si').addEventListener('click', () => $('dlg-excluido').close('si'));
$('exc-no').addEventListener('click', () => $('dlg-excluido').close('no'));

$('mes-ant').addEventListener('click', () => cambiarMes(-1));
$('mes-sig').addEventListener('click', () => cambiarMes(1));
function cambiarMes(n) {
  const [y, m] = state.mes.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  state.mes = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  renderCalendario();
}

for (const b of document.querySelectorAll('#nav button')) b.addEventListener('click', () => mostrar(b.dataset.ir));

$('form-ajustes').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('aj-error');
  const perfil = leerPerfil($('aj-perfil'), 'aj');
  err.textContent = '';
  if (!perfil) { fallo(primerSinResponder($('aj-perfil'), 'aj'), err, 'Responde las dos preguntas.'); return; }
  if (await persistir((d) => ({ ...d, perfil: { ...perfil, modo: d.perfil.modo, revisado: d.perfil.revisado } }))) { renderTodo(); msg('Respuestas guardadas.'); }
});

$('form-modo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const modo = $('aj-modo').querySelector('input:checked')?.value;
  if (!modo) return;
  if (await persistir((d) => ({ ...d, perfil: { ...d.perfil, modo } }))) { renderTodo(); msg('Modo guardado. Tus datos siguen igual.'); }
});

// Borra los inicios y el perfil de la pareja actual y vuelve a las preguntas; el PIN y el código de recuperación no se tocan.
$('btn-pareja').addEventListener('click', async () => {
  const ok = await confirmar({
    titulo: '¿Cambiar de pareja?',
    texto: 'Se borran los inicios de regla y las respuestas de la pareja actual. Tu PIN y tu código de recuperación se conservan. Ritmo vuelve a hacer las preguntas iniciales.',
    ok: 'Cambiar de pareja',
    escribir: 'BORRAR',
  });
  if (!ok || !state.datos) return;
  if (!(await persistir(() => vacio('hombre')))) return;
  $('fecha-regla').value = '';
  entrar();
  msgVisible('Listo. Anota los datos de la nueva pareja.');
});

// Casilla "Mostrar la frase": alterna el tipo de los campos de frase del diálogo.
function verFrase(casilla, campos) {
  $(casilla).addEventListener('change', (e) => { for (const c of campos) $(c).type = e.target.checked ? 'text' : 'password'; });
}
// Al cerrar, las frases no se quedan en los campos y el foco vuelve al botón que abrió el diálogo.
function alCerrar(dlg, campos, casilla, origen) {
  $(dlg).addEventListener('close', () => {
    for (const c of campos) { $(c).value = ''; $(c).type = 'password'; }
    $(casilla).checked = false;
    if (state.datos) $(origen).focus();
  });
}
verFrase('exp-ver', ['exp-frase1', 'exp-frase2']);
verFrase('imp-ver', ['imp-frase']);
alCerrar('dlg-exportar', ['exp-frase1', 'exp-frase2'], 'exp-ver', 'btn-exportar');
alCerrar('dlg-importar', ['imp-frase'], 'imp-ver', 'btn-importar');

$('btn-exportar').addEventListener('click', () => {
  $('exp-error').textContent = '';
  limpiarInvalidos();
  $('dlg-exportar').showModal();
});
$('exp-cancelar').addEventListener('click', () => $('dlg-exportar').close(''));
$('exp-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('exp-error');
  const f1 = $('exp-frase1').value;
  err.textContent = '';
  if (!almacen.validarFrase(f1)) { fallo($('exp-frase1'), err, 'La frase debe tener entre 12 y 200 caracteres.'); return; }
  if (f1 !== $('exp-frase2').value) { fallo($('exp-frase2'), err, 'Las dos frases no coinciden.'); return; }
  let blob;
  try { blob = await almacen.exportarBlob(state.datos, f1); } catch { fallo($('exp-frase1'), err, 'No se pudo exportar la copia.'); return; }
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url;
  a.download = `ritmo-copia-${state.hoy}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  $('dlg-exportar').close('ok');
  // El aviso de frase débil no bloquea: la copia ya se exportó.
  const aviso = almacen.avisoFrase(f1);
  msgVisible('Copia exportada. Se abre con la frase que escribiste: no se puede recuperar si la olvidas.' + (aviso ? ' ' + aviso : ''));
});

$('btn-importar').addEventListener('click', () => {
  $('imp-archivo').value = ''; $('imp-frase').value = ''; $('imp-error').textContent = '';
  limpiarInvalidos();
  $('dlg-importar').showModal();
});
$('imp-cancelar').addEventListener('click', () => $('dlg-importar').close(''));
$('imp-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('imp-error');
  const file = $('imp-archivo').files[0];
  const frase = $('imp-frase').value;
  err.textContent = '';
  if (!file) { fallo($('imp-archivo'), err, 'Elige el archivo de la copia.'); return; }
  if (!frase) { fallo($('imp-frase'), err, 'Escribe la frase de la copia.'); return; }
  const ok = await confirmar({
    titulo: '¿Reemplazar tus datos?',
    texto: 'Esto reemplaza tus datos actuales. Tu PIN sigue igual.',
    ok: 'Reemplazar',
  });
  if (!ok || !state.datos) return;
  let datos;
  try {
    datos = await almacen.importar(file, frase);
  } catch (ex) {
    if (!state.datos) return; // se bloqueó mientras importaba
    const m = ex && ex.message;
    if (m === almacen.ERR_FRASE) fallo($('imp-frase'), err, 'Frase incorrecta.');
    else if (m === almacen.ERR_ARCHIVO) fallo($('imp-archivo'), err, 'Archivo no válido.');
    else fallo($('imp-archivo'), err, 'No se pudo importar.');
    return;
  }
  if (!state.datos) return; // se bloqueó mientras importaba: no se entra sin PIN
  state.datos = datos;
  limpiarPantallas(); // cierra el diálogo y vacía lo que había en pantalla
  entrar('ajustes'); // sin inicios, entrar lleva a las preguntas
  msgVisible('Copia importada. Tu PIN sigue igual.');
});

$('btn-bloquear').addEventListener('click', bloquear);
$('btn-codigo-nuevo').addEventListener('click', async () => {
  const ok = await confirmar({
    titulo: '¿Crear un código nuevo?',
    texto: 'El código anterior dejará de servir en este teléfono cuando anotes el nuevo.',
    ok: 'Crear código nuevo',
  });
  if (!ok || !state.datos) return;
  try { await almacen.nuevoCodigo(); } catch { msgVisible('No se pudo crear el código.'); return; }
  mostrarCodigo(() => { mostrar('ajustes'); msgVisible('Código nuevo guardado. El anterior ya no sirve en este teléfono.'); });
});
$('btn-borrar').addEventListener('click', () => borrarTodo('Se eliminan todos tus datos de este dispositivo. No se puede deshacer.'));

async function borrarTodo(texto) {
  const ok = await confirmar({ titulo: '¿Borrar todo?', texto, ok: 'Borrar todo', escribir: 'BORRAR' });
  if (!ok) return;
  try { await almacen.borrarTodo(); } catch { msgVisible('No se pudo borrar.'); return; }
  state.datos = null;
  state.modo = null;
  intentos = { n: 0, hasta: 0 };
  guardarIntentos();
  ls('del', LS_VISTO);
  limpiarPantallas();
  mostrar('bienvenida');
  msgVisible('Datos borrados.');
}

$('conf-cancelar').addEventListener('click', () => $('dlg-confirmar').close(''));
$('conf-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (confirmarTexto && $('conf-campo').value.trim() !== confirmarTexto) {
    fallo($('conf-campo'), $('conf-error'), `Escribe ${confirmarTexto} en mayúsculas.`);
    return;
  }
  $('dlg-confirmar').close('ok');
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    state.ocultoDesde = Date.now();
    clearTimeout(temporizadorOculto);
    if (state.datos) temporizadorOculto = setTimeout(() => { if (state.datos) bloquear(); }, BLOQUEO_MS);
    return;
  }
  clearTimeout(temporizadorOculto);
  const desde = state.ocultoDesde;
  state.ocultoDesde = null;
  if (state.datos && desde && Date.now() - desde >= BLOQUEO_MS) bloquear();
  else refrescarDia();
});
setInterval(() => { if (!document.hidden) refrescarDia(); }, 60000);
// Además del intervalo (que se frena en segundo plano), un aviso justo después de la próxima medianoche local.
let medianoche = null;
function programarMedianoche() {
  clearTimeout(medianoche);
  const ahora = new Date();
  const sig = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1, 0, 0, 1);
  medianoche = setTimeout(() => { refrescarDia(); programarMedianoche(); }, sig - ahora);
}

// ---- Inicio ----
async function iniciar() {
  const hoy = ciclo.hoyISO(), sinDatos = vacio('mujer');
  $('b-collar').append(collar(null, true, ciclo.ventana(sinDatos, hoy), ciclo.diasMuyBajo(sinDatos, hoy)));
  programarMedianoche();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  let hay;
  try { hay = await almacen.existe(); } catch {
    // Crear un PIN aquí podría pisar datos que sí existen y no se pueden leer.
    mostrar('error');
    return;
  }
  if (hay) { mostrar('bloqueo'); iniciarCuenta(); }
  else mostrar(ls('get', LS_VISTO) ? 'modo' : 'bienvenida');
}
if (!enMarco) iniciar();
