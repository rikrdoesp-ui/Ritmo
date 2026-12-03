// Cifrado (Web Crypto) + IndexedDB + exportar/importar. Sin dependencias.
// El PIN, el código de recuperación y la llave de datos (DEK) nunca se guardan en claro:
// la DEK vive solo en `sesion`, y en disco solo hay copias envueltas con la llave del PIN y la del código.

const ITER = 600_000;
const ITER_MIN = 100_000;
const ITER_MAX = 2_000_000;
const MAX_BYTES = 1_048_576; // 1 MB
export const MAX_INICIOS = 500;
export const ERR_ARCHIVO = 'Archivo no válido';
export const ERR_PIN = 'PIN incorrecto';
export const ERR_FRASE = 'Frase incorrecta';
export const ERR_CODIGO = 'Código incorrecto';
export const ERR_CODIGO_FORMATO = 'Código no válido';
// Sin 0/O/1/I/L/U para que se pueda copiar a mano sin confundir letras.
const ALFABETO = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const LARGO_CODIGO = 20;

function generarCodigo() {
  const t = [];
  const tope = 256 - (256 % ALFABETO.length); // rechazo: sin sesgo de módulo
  while (t.length < LARGO_CODIGO) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (b < tope && t.length < LARGO_CODIGO) t.push(ALFABETO[b % ALFABETO.length]);
    }
  }
  const s = t.join('');
  return [0, 4, 8, 12, 16].map((i) => s.slice(i, i + 4)).join('-');
}

function normalizarCodigo(c) {
  const t = typeof c === 'string' ? c.toUpperCase().replace(/[\s-]/g, '') : '';
  if (t.length !== LARGO_CODIGO || [...t].some((x) => !ALFABETO.includes(x))) throw new Error(ERR_CODIGO_FORMATO);
  return t;
}

// Cuenta caracteres reales ([...] no parte emojis ni tildes), no bytes.
export function validarFrase(frase) {
  if (typeof frase !== 'string') return false;
  const n = [...frase].length;
  return n >= 12 && n <= 200;
}

// Advertencia (no bloquea) para frases fáciles de adivinar; null si no hay nada que avisar.
export function avisoFrase(frase) {
  if (typeof frase !== 'string') return null;
  const t = frase.trim();
  if (/^\d+$/.test(t) || (t && !/\s/.test(t))) return 'Es más difícil de adivinar si usas varias palabras.';
  return null;
}

// Espera tras n PIN incorrectos seguidos: 0 hasta 4, luego 30 s duplicando, tope 1 h.
export const esperaMs = (n) => (n < 5 ? 0 : Math.min(30 * 2 ** (n - 5), 3600) * 1000);

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function deB64(s, largo) {
  // atob tolera espacios y basura; la regex lo hace estricto.
  if (typeof s !== 'string' || s.length % 4 || !B64_RE.test(s)) throw new Error(ERR_ARCHIVO);
  let u8;
  try { u8 = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { throw new Error(ERR_ARCHIVO); }
  if (largo !== undefined && u8.length !== largo) throw new Error(ERR_ARCHIVO);
  return u8;
}

const esObjetoPlano = (o) =>
  o !== null && typeof o === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(o));

// Devuelve una copia nueva construida campo por campo: los campos extra y
// `__proto__` nunca llegan al resultado, así que no hay contaminación posible.
export function validarDatos(d) {
  const malo = () => new Error(ERR_ARCHIVO);
  if (!esObjetoPlano(d) || Object.hasOwn(d, '__proto__') || d.v !== 1) throw malo();
  const { inicios, perfil } = d;
  if (!Array.isArray(inicios) || inicios.length > MAX_INICIOS) throw malo();
  if (!esObjetoPlano(perfil) || Object.hasOwn(perfil, '__proto__')) throw malo();
  if (!['si', 'no', 'nose'].includes(perfil.ciclosEnRango)) throw malo();
  if (typeof perfil.excluido !== 'boolean') throw malo();
  for (const f of inicios) if (!fechaReal(f)) throw malo();
  if (perfil.revisado !== undefined && !fechaReal(perfil.revisado)) throw malo();
  // Opcional por compatibilidad: los datos anteriores al modo hombre son de mujer.
  if (perfil.modo !== undefined && !['mujer', 'hombre'].includes(perfil.modo)) throw malo();
  return {
    v: 1,
    inicios: [...new Set(inicios)].sort(),
    perfil: {
      ciclosEnRango: perfil.ciclosEnRango,
      excluido: perfil.excluido,
      modo: perfil.modo ?? 'mujer',
      ...(perfil.revisado !== undefined && { revisado: perfil.revisado }),
    },
  };
}

export function fechaReal(f) {
  if (typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const [a, m, d] = f.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d));
  return t.getUTCFullYear() === a && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

// Las llaves se derivan del texto en NFC (una "ñ" tecleada de otra forma da la misma llave). `crudo` solo
// sirve para abrir datos creados antes de normalizar: ver conReintento.
async function derivar(pin, salt, iter, usos = ['encrypt', 'decrypt'], crudo = false) {
  const base = await crypto.subtle.importKey('raw', enc.encode(crudo ? pin : pin.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false, // no extraíble
    usos,
  );
}

// Si falla con NFC y el texto crudo es distinto, reintenta con el crudo (datos anteriores a la normalización).
async function conReintento(secreto, fn) {
  try { return await fn(false); } catch (e) {
    if (typeof secreto === 'string' && secreto.normalize('NFC') !== secreto) return fn(true);
    throw e;
  }
}

async function sellar(llave, salt, iter, datos) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // IV nuevo en cada cifrado
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    llave,
    enc.encode(JSON.stringify(validarDatos(datos))),
  );
  return { v: 1, kdf: 'PBKDF2-SHA256', iter, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}

// `iter` solo existe para que las pruebas no tarden 600 000 iteraciones por llamada.
// La interfaz nunca lo pasa (crear usa el valor fijo), y descifrar acota el rango
// de todos modos, así que no sirve para debilitar datos reales sin que se note.
async function llaveNueva(pin, iter) {
  if (typeof pin !== 'string' || !pin) throw new Error('PIN vacío');
  if (!Number.isInteger(iter) || iter < ITER_MIN || iter > ITER_MAX) throw new Error('Iteraciones fuera de rango');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { llave: await derivar(pin, salt, iter), salt };
}

export async function cifrar(pin, datos, iter = ITER) {
  const { llave, salt } = await llaveNueva(pin, iter);
  return sellar(llave, salt, iter, datos);
}

// Valida el sobre y devuelve sus partes ya decodificadas.
function leerSobre(s) {
  if (!esObjetoPlano(s) || s.v !== 1 || s.kdf !== 'PBKDF2-SHA256') throw new Error(ERR_ARCHIVO);
  if (!Number.isInteger(s.iter) || s.iter < ITER_MIN || s.iter > ITER_MAX) throw new Error(ERR_ARCHIVO);
  const ct = deB64(s.ct);
  if (ct.length < 16) throw new Error(ERR_ARCHIVO); // al menos la etiqueta GCM
  return { iter: s.iter, salt: deB64(s.salt, 16), iv: deB64(s.iv, 12), ct };
}

async function abrirSobre(pin, sobre, errClave = ERR_PIN) {
  if (typeof pin !== 'string' || !pin) throw new Error(errClave);
  const { iter, salt, iv, ct } = leerSobre(sobre);
  return conReintento(pin, async (crudo) => {
    const llave = await derivar(pin, salt, iter, undefined, crudo);
    let claro;
    try {
      claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, llave, ct);
    } catch {
      throw new Error(errClave); // sobre bien formado: AES-GCM solo falla por llave o manipulación
    }
    let datos;
    try { datos = validarDatos(JSON.parse(dec.decode(claro))); } catch { throw new Error(ERR_ARCHIVO); }
    return { datos, llave, salt, iter };
  });
}

export async function descifrar(pin, sobre, errClave) {
  return (await abrirSobre(pin, sobre, errClave)).datos;
}

// ---- IndexedDB ----

const peticion = (r) =>
  new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });

function bd() {
  const r = indexedDB.open('ritmo', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  return peticion(r);
}

async function kv(modo, fn) {
  const db = await bd();
  try {
    const tx = db.transaction('kv', modo);
    const res = peticion(fn(tx.objectStore('kv')));
    res.catch(() => {}); // el error real sale por la transacción o por el await de abajo
    await new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = tx.onabort = (e) => mal(e?.target?.error ?? tx.error); });
    return await res;
  } finally {
    db.close();
  }
}

const leerGuardado = () => kv('readonly', (s) => s.get('sobre'));
const escribir = (sobre) => kv('readwrite', (s) => s.put(sobre, 'sobre'));

// Sobre v2: { v:2, datos:{iv,ct}, pin:{kdf,iter,salt,iv,ct}, rec:{...} }. `datos` va con la DEK;
// `pin` y `rec` son la DEK envuelta (AES-GCM) con la llave derivada del PIN y del código.
const usosKek = ['wrapKey', 'unwrapKey'];
// La DEK es extraíble pero nunca sale de este módulo: hace falta para re-envolverla (recuperar, código nuevo).
const nuevaDek = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
const DEK_ENV_CT = 48; // 32 bytes + etiqueta GCM

async function envolver(secreto, dek) {
  const salt = crypto.getRandomValues(new Uint8Array(16)); // sal propia por envoltura
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const kek = await derivar(secreto, salt, ITER, usosKek);
  const ct = await crypto.subtle.wrapKey('raw', dek, kek, { name: 'AES-GCM', iv });
  return { kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}

function leerEnvoltura(e) {
  if (!esObjetoPlano(e) || e.kdf !== 'PBKDF2-SHA256') throw new Error(ERR_ARCHIVO);
  if (!Number.isInteger(e.iter) || e.iter < ITER_MIN || e.iter > ITER_MAX) throw new Error(ERR_ARCHIVO);
  return { iter: e.iter, salt: deB64(e.salt, 16), iv: deB64(e.iv, 12), ct: deB64(e.ct, DEK_ENV_CT) };
}

async function desenvolver(secreto, envoltura, errClave) {
  const { iter, salt, iv, ct } = leerEnvoltura(envoltura);
  return conReintento(secreto, async (crudo) => {
    const kek = await derivar(secreto, salt, iter, usosKek, crudo);
    try {
      return await crypto.subtle.unwrapKey('raw', ct, kek, { name: 'AES-GCM', iv }, 'AES-GCM', true, ['encrypt', 'decrypt']);
    } catch {
      throw new Error(errClave); // sobre bien formado: solo falla por llave o manipulación
    }
  });
}

async function sellarDatos(dek, datos) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // IV nuevo en cada cifrado
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dek, enc.encode(JSON.stringify(validarDatos(datos))));
  return { iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}

function leerDatosCifrados(d) {
  if (!esObjetoPlano(d)) throw new Error(ERR_ARCHIVO);
  const iv = deB64(d.iv, 12);
  const ct = deB64(d.ct);
  if (ct.length < 16) throw new Error(ERR_ARCHIVO);
  return { iv, ct };
}

async function abrirDatos(dek, d) {
  const { iv, ct } = leerDatosCifrados(d);
  try {
    return validarDatos(JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, dek, ct))));
  } catch { throw new Error(ERR_ARCHIVO); }
}

// Valida la forma completa del sobre v2 antes de tocar nada.
function validarSobreV2(s) {
  if (!esObjetoPlano(s) || s.v !== 2) throw new Error(ERR_ARCHIVO);
  leerDatosCifrados(s.datos);
  leerEnvoltura(s.pin);
  leerEnvoltura(s.rec);
  if (typeof s.recOk !== 'boolean') throw new Error(ERR_ARCHIVO);
  if (s.recNuevo !== undefined) leerEnvoltura(s.recNuevo);
  return s;
}

const esV2 = (g) => esObjetoPlano(g) && g.v === 2;

// Toda escritura pasa por aquí: una a la vez, también entre pestañas (Web Locks). Sin Web Locks,
// una cola en el módulo cubre la misma pestaña. No anidar: fn no puede llamar a otra función con candado.
let cola = Promise.resolve();
function conCandado(fn) {
  if (globalThis.navigator?.locks) return navigator.locks.request('ritmo-sobre', fn);
  const r = cola.then(fn);
  cola = r.catch(() => {});
  return r;
}

let sesion = null; // { dek, sobre }: la DEK y el último sobre v2 escrito
let pendiente = null; // código que la interfaz aún no ha mostrado
let pendienteEnv = null; // la envoltura de recNuevo que corresponde a `pendiente`

// Lee el sobre del disco (no el de la sesión), le aplica `cambiar(sobre, datos)` y lo escribe. Si otra pestaña borró todo,
// falla en vez de resucitar datos. La DEK no cambia nunca, así que la de la sesión sigue valiendo aunque
// otra pestaña haya cambiado el PIN o el código.
function modificar(dek, cambiar) {
  return conCandado(async () => {
    if (!sesion || sesion.dek !== dek) throw new Error('Almacén bloqueado');
    const g = await leerGuardado();
    if (!esV2(g)) throw new Error('Almacén bloqueado');
    validarSobreV2(g);
    // La DEK de la sesión debe ser la de ese sobre: si otra pestaña borró todo y creó cuenta nueva, no vale.
    let datos;
    try { datos = await abrirDatos(dek, g.datos); } catch { throw new Error('Almacén bloqueado'); }
    const nuevo = await cambiar(g, datos);
    await escribir(nuevo);
    sesion.sobre = nuevo;
    return nuevo;
  });
}

export const codigoPendiente = () => pendiente;
// Compara lo que escribió la usuaria con el código pendiente (sin mayúsculas, espacios ni guiones).
export function coincideCodigo(texto) {
  try { return pendiente !== null && normalizarCodigo(texto) === normalizarCodigo(pendiente); } catch { return false; }
}
// La usuaria anotó el código completo. Si era un código nuevo (recNuevo) pasa a ser el vigente y el anterior
// deja de servir; si era el primero (crear o migrar), solo se marca como anotado. Hasta entonces, si la app se
// cierra o se bloquea, al abrir se descarta el nuevo (y un primer código se regenera).
export async function confirmarCodigo() {
  if (!sesion) throw new Error('Almacén bloqueado');
  const env = pendienteEnv;
  await modificar(sesion.dek, (d) => {
    const { recNuevo, ...resto } = d;
    // otra pestaña pidió un código nuevo (o regeneró el primero) después: esta usuaria no ha visto el vigente
    if (recNuevo ? !env || recNuevo.salt !== env.salt : env && d.rec.salt !== env.salt) throw new Error('Código desactualizado');
    return { ...resto, ...(recNuevo && { rec: recNuevo }), recOk: true };
  });
  pendiente = null;
  pendienteEnv = null;
}

export async function existe() {
  return (await leerGuardado()) !== undefined;
}

async function sobreNuevo(pin, codigo, datos, dek) {
  return {
    v: 2,
    datos: await sellarDatos(dek, datos),
    pin: await envolver(pin, dek),
    rec: await envolver(normalizarCodigo(codigo), dek),
    recOk: false,
  };
}

export async function crear(pin, datos) {
  if (typeof pin !== 'string' || !pin) throw new Error('PIN vacío');
  const dek = await nuevaDek();
  const codigo = generarCodigo();
  const sobre = await sobreNuevo(pin, codigo, datos, dek);
  try {
    // add falla si ya hay datos: nunca se sobrescribe un almacén existente.
    await kv('readwrite', (s) => s.add(sobre, 'sobre'));
  } catch (e) {
    if (e?.name === 'ConstraintError') throw new Error('Ya hay datos');
    throw e;
  }
  sesion = { dek, sobre };
  pendiente = codigo;
  pendienteEnv = sobre.rec;
  return codigo;
}

// Todo dentro del candado: si otra llamada ya migró el v1, aquí se lee v2 y se sigue por esa rama.
export function abrir(pin) {
  return conCandado(async () => {
    const guardado = await leerGuardado();
    if (guardado === undefined) throw new Error(ERR_ARCHIVO);
    if (esV2(guardado)) {
      validarSobreV2(guardado);
      if (typeof pin !== 'string' || !pin) throw new Error(ERR_PIN);
      const dek = await desenvolver(pin, guardado.pin, ERR_PIN);
      const datos = await abrirDatos(dek, guardado.datos);
      // Un código nuevo sin confirmar se descarta: el anterior sigue sirviendo y no queda nada pendiente.
      const { recNuevo, ...resto } = guardado;
      let sobre = resto;
      let codigo = null;
      if (guardado.recOk === false) {
        // El primer código no se confirmó (se cerró la app antes): se reemplaza y se vuelve a mostrar.
        codigo = generarCodigo();
        sobre = { ...resto, rec: await envolver(normalizarCodigo(codigo), dek) };
      }
      if (recNuevo !== undefined || codigo) await escribir(sobre);
      sesion = { dek, sobre };
      pendiente = codigo;
      pendienteEnv = codigo ? sobre.rec : null;
      return datos;
    }
    // Sobre v1 (llave derivada del PIN): se abre como antes y se migra a v2 en el acto.
    const { datos } = await abrirSobre(pin, guardado);
    const dek = await nuevaDek();
    const codigo = generarCodigo();
    const sobre = await sobreNuevo(pin, codigo, datos, dek);
    await escribir(sobre);
    sesion = { dek, sobre };
    pendiente = codigo;
    pendienteEnv = sobre.rec;
    return datos;
  });
}

// Entra con el código y pone un PIN nuevo; el código sigue sirviendo.
export async function recuperar(codigo, nuevoPin) {
  const clave = normalizarCodigo(codigo);
  if (typeof nuevoPin !== 'string' || !nuevoPin) throw new Error('PIN vacío');
  return conCandado(async () => {
    const guardado = await leerGuardado();
    if (guardado === undefined) throw new Error(ERR_ARCHIVO);
    if (!esV2(guardado)) throw new Error(esObjetoPlano(guardado) && guardado.v === 1 ? ERR_CODIGO : ERR_ARCHIVO); // un v1 aún no tiene código
    validarSobreV2(guardado);
    const dek = await desenvolver(clave, guardado.rec, ERR_CODIGO);
    const datos = await abrirDatos(dek, guardado.datos);
    const sobre = { ...guardado, pin: await envolver(nuevoPin, dek), recOk: true }; // entró con el código: lo tiene
    await escribir(sobre);
    sesion = { dek, sobre };
    return datos;
  });
}

// Prepara un código nuevo en `recNuevo`. El vigente (`rec`) sigue sirviendo hasta confirmarCodigo().
export async function nuevoCodigo() {
  if (!sesion) throw new Error('Almacén bloqueado');
  const { dek } = sesion;
  const codigo = generarCodigo();
  const env = await envolver(normalizarCodigo(codigo), dek);
  await modificar(dek, (d) => ({ ...d, recNuevo: env }));
  pendiente = codigo;
  pendienteEnv = env;
  return codigo;
}

// Solo se re-cifran los datos; las envolturas del PIN y del código no cambian.
export async function guardar(datos) {
  if (!sesion) throw new Error('Almacén bloqueado');
  const { dek } = sesion;
  await modificar(dek, async (d) => ({ ...d, datos: await sellarDatos(dek, datos) }));
}

// Lee los datos del disco, aplica `cambiar` (devuelve los datos nuevos o lanza) y escribe, todo dentro del
// candado: dos pestañas no se pisan los cambios. Devuelve los datos nuevos.
export async function actualizar(cambiar) {
  if (!sesion) throw new Error('Almacén bloqueado');
  const { dek } = sesion;
  let nuevos;
  await modificar(dek, async (g, datos) => {
    nuevos = validarDatos(await cambiar(datos));
    return { ...g, datos: await sellarDatos(dek, nuevos) };
  });
  return nuevos;
}

export function cerrar() {
  sesion = null;
  pendiente = null;
  pendienteEnv = null;
}

export async function borrarTodo() {
  cerrar();
  await conCandado(() => kv('readwrite', (s) => s.clear()));
}

// La copia que sale del teléfono se cifra con una frase aparte, no con el PIN.
export async function exportarBlob(datos, frase) {
  if (!sesion) throw new Error('Almacén bloqueado');
  if (!validarFrase(frase)) throw new Error('Frase muy corta');
  return new Blob([JSON.stringify(await cifrar(frase, datos))], { type: 'application/json' });
}

export async function importar(file, frase) {
  if (!sesion) throw new Error('Almacén bloqueado');
  if (!file || typeof file.size !== 'number' || file.size > MAX_BYTES) throw new Error(ERR_ARCHIVO);
  let sobre;
  try { sobre = JSON.parse(await file.text()); } catch { throw new Error(ERR_ARCHIVO); }
  const datos = await descifrar(frase, sobre, ERR_FRASE);
  await guardar(datos); // con la llave de la sesión: el PIN no cambia
  return datos;
}
