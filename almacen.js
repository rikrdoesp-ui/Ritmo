// Cifrado (Web Crypto) + IndexedDB + exportar/importar. Sin dependencias.
// El PIN y la llave nunca se guardan: la CryptoKey vive solo en `sesion`.

const ITER = 600_000;
const ITER_MIN = 100_000;
const ITER_MAX = 2_000_000;
const MAX_BYTES = 1_048_576; // 1 MB
export const MAX_INICIOS = 500;
export const ERR_ARCHIVO = 'Archivo no válido';
export const ERR_PIN = 'PIN incorrecto';
export const ERR_FRASE = 'Frase incorrecta';

// Cuenta caracteres reales ([...] no parte emojis ni tildes), no bytes.
export function validarFrase(frase) {
  if (typeof frase !== 'string') return false;
  const n = [...frase].length;
  return n >= 10 && n <= 200;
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
  return {
    v: 1,
    inicios: [...new Set(inicios)].sort(),
    perfil: {
      ciclosEnRango: perfil.ciclosEnRango,
      excluido: perfil.excluido,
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

async function derivar(pin, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false, // no extraíble
    ['encrypt', 'decrypt'],
  );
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
  const llave = await derivar(pin, salt, iter);
  let claro;
  try {
    claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, llave, ct);
  } catch {
    throw new Error(errClave); // sobre bien formado: AES-GCM solo falla por llave o manipulación
  }
  let datos;
  try { datos = validarDatos(JSON.parse(dec.decode(claro))); } catch { throw new Error(ERR_ARCHIVO); }
  return { datos, llave, salt, iter };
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
    await new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => mal(tx.error); });
    return await res;
  } finally {
    db.close();
  }
}

const leerGuardado = () => kv('readonly', (s) => s.get('sobre'));
const escribir = (sobre) => kv('readwrite', (s) => s.put(sobre, 'sobre'));

let sesion = null; // { llave, salt, iter }

export async function existe() {
  return (await leerGuardado()) !== undefined;
}

export async function crear(pin, datos) {
  const { llave, salt } = await llaveNueva(pin, ITER);
  const sobre = await sellar(llave, salt, ITER, datos);
  try {
    // add falla si ya hay datos: nunca se sobrescribe un almacén existente.
    await kv('readwrite', (s) => s.add(sobre, 'sobre'));
  } catch (e) {
    if (e?.name === 'ConstraintError') throw new Error('Ya hay datos');
    throw e;
  }
  sesion = { llave, salt, iter: ITER };
}

export async function abrir(pin) {
  const guardado = await leerGuardado();
  if (guardado === undefined) throw new Error(ERR_ARCHIVO);
  const { datos, llave, salt, iter } = await abrirSobre(pin, guardado);
  sesion = { llave, salt, iter };
  return datos;
}

export async function guardar(datos) {
  if (!sesion) throw new Error('Almacén bloqueado');
  await escribir(await sellar(sesion.llave, sesion.salt, sesion.iter, datos));
}

export function cerrar() {
  sesion = null;
}

export async function borrarTodo() {
  sesion = null;
  await kv('readwrite', (s) => s.clear());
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
