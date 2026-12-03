# Ritmo: diseño y contratos entre módulos

PWA en español para saber qué días tiene una mujer riesgo bajo o alto de embarazo según el
calendario del ciclo (ventana de riesgo alto de los días 11 a 17). Sin cuenta, sin servidor, sin red después de instalarla. Datos cifrados
con un PIN en el propio dispositivo. Proyecto de portafolio con repo público.

## Reglas del método (no cambiar sin hablar con Ricardo)

- Día 1 del ciclo = primer día de sangrado. Días 11 a 17 inclusive: riesgo alto. Decisión de Ricardo (1-dic-2026), ver más abajo.
- El método solo aplica con ciclos de 26 a 32 días (duración = días entre dos inicios seguidos).
- Si en los últimos 12 meses hay más de un ciclo completo fuera de 26-32, el método deja de aplicar.
  Con exactamente uno, sigue aplicando pero se avisa.
- Si el ciclo en curso pasa de 32 días sin nueva regla: estado "retraso" (se trata como riesgo alto
  y se sugiere una prueba de embarazo). Decisión de Ricardo (1-dic-2026): el retraso se muestra
  aunque el método no aplique; solo no se muestra si no hay ningún inicio registrado.
- Decisión de Ricardo (1-dic-2026): cuando un inicio nuevo cierra un ciclo fuera de 26-32, la app
  vuelve a preguntar si hubo parto, lactancia o anticonceptivo hormonal reciente (no cada X meses).
- No aplica si la usuaria indicó parto reciente, lactancia o que dejó un anticonceptivo hormonal
  hace menos de 3 meses (`perfil.excluido`), ni si dijo que sus ciclos no caen en 26-32.
- Si dijo "no sé", se registra y no se calcula riesgo hasta tener 2 ciclos completos (3 inicios),
  ambos dentro de 26-32.
- Nunca se dice "seguro". Textos: "Riesgo alto: usa condón", "Riesgo bajo", "Faltan datos",
  "El método no aplica ahora", "Retraso: considera una prueba de embarazo".
- Decisión de Ricardo (1-dic-2026): la ventana de riesgo alto pasa de 8-19 (Método de Días Fijos) a
  11-17; bajo en 1-10 y 18-32. Se quitó el nombre del método y la cifra de efectividad 95/88 (solo
  vale para 8-19). Aviso obligatorio en bienvenida, Ajustes y README: es una ventana más corta que
  la estudiada, con más riesgo de embarazo y sin efectividad medida; los días 8, 9, 10, 18 y 19
  también pueden ser fértiles. En Hoy, un día bajo entre 8 y 19 añade "Este día puede ser fértil
  según el Método de Días Fijos." Constantes en ciclo.js (FERTIL_*, DIAS_FIJOS_*). No protege de infecciones de transmisión sexual. No reemplaza a un
  profesional de salud.
- Decisión de Ricardo (1-dic-2026): la ventana de riesgo alto se ajusta a los ciclos de cada usuaria
  (método del calendario). Ciclos válidos: ciclos completos (de `ciclos()`) cuyo `fin` está en los
  últimos 365 días, solo con inicios <= hoy. Con menos de 6: ventana fija 11-17 (`FERTIL_INI`,
  `FERTIL_FIN`). Con 6 o más: inicio = (ciclo más corto) - 18, fin = (ciclo más largo) - 11; inicio no
  menor que 1, fin no mayor que `MAX_CICLO` (32), y si queda inicio > fin se usa la fija. La regla de
  rango 26-32, `evaluar`, el retraso desde 33, el perfil y la pregunta pendiente no cambian. La tarjeta
  de Hoy dice qué ventana se usa y con cuántos ciclos. Bienvenida, Ajustes y README explican que el
  método del calendario también tiene margen de error. Los ciclos fuera de 26-32 también cuentan
  para el más corto y el más largo.
- Decisión de Ricardo (1-dic-2026): nivel nuevo "riesgo muy bajo" (`'muybajo'`). Regla exacta: el método aplica, el
  día NO está en la ventana de riesgo alto (`ventana(datos, hoy)`) y el día del ciclo es 1 a 8, o es >=
  (largoRef - 7) y <= 32. largoRef = el ciclo más corto de `ventana(...)` si `personal` es true, y 26 (`MIN_CICLO`) si
  no (ventana general: días 19 a 32). Si la ventana alta cae sobre esos días (p. ej. empieza en 7), gana el alto. El resto de
  los días bajos siguen 'bajo'; alto, retraso, sin-datos y no-aplica no cambian. Lógica en `diasMuyBajo(datos, hoy)` →
  `{ hastaIni: 8, desde: n }`.
- Voz panameña (1-dic-2026): los textos de Hoy y el resumen de la semana usan expresiones panameñas; los motivos de
  no-aplica (salud) se quedan serios. La etiqueta de riesgo siempre va visible en el título de la tarjeta. Textos cortos:
  "Riesgo alto", "Muy bajo", "Riesgo bajo", "Retraso" (lectores: "riesgo muy bajo"). La frase de muy bajo quedó
  "Riesgo muy bajo, pero no es cero": Claude no aceptó "sin miedo" por ser falso para esos días.
- Matiz de Ricardo (1-dic-2026, después): en los días 1 a 5 del ciclo (`DIAS_REGLA_SIN_RIESGO`) el detalle de muy bajo
  dice "Dale sus bombazos sin miedo: estos días el riesgo es prácticamente cero."; los días 6 a 8 y los últimos 8 siguen
  con "Dale con tus bombazos. Riesgo muy bajo, pero no es cero." El título es "Riesgo muy bajo" en ambos casos. Bienvenida
  y Ajustes dicen: "En los días de la regla (1 a 5) el riesgo es prácticamente cero; en los demás días de riesgo muy bajo
  no es cero." Esa frase es una decisión de Ricardo y no una cifra medida: es "prácticamente cero", no "cero" ni "seguro".
  Sigue prohibido "seguro", "no hay riesgo" y todo lo de elegir el sexo del bebé.
- Visual de muy bajo: color `--mbajo-bg/--mbajo-tx/--mbajo-bd` (verde azulado). Claro: #d6f1f0 / #0a4448 / #0b7285
  (texto sobre fondo 9.15:1, borde sobre fondo 4.71:1). Oscuro: #123a42 / #c8f1f5 / #5ccfdf (10.15:1 y 6.69:1). Cuenta
  chica y hueca con anillo grueso (bajo es chica y rellena) en collar, tira, calendario y leyenda.
- Decisión de Ricardo (1-dic-2026): modo mujer y modo hombre (`perfil.modo`). Solo cambian los textos (segunda persona
  en mujer, tercera en hombre, que lleva el ciclo de su pareja). La lógica del ciclo, el cifrado, el PIN, el código de
  recuperación, las advertencias de salud y lo visual no cambian. Es una sola pareja a la vez: no hay forma de llevar dos
  perfiles. En Ajustes, "Cambiar de pareja" (solo en modo hombre, confirmado escribiendo BORRAR) borra los inicios y deja
  el perfil en las preguntas iniciales (sin `revisado`); conserva el PIN y el código de recuperación (usa `guardar`, no `borrarTodo`).
- No se usa Ogino-Knaus. El sintotérmico queda para la versión 2.

## Archivos

```
index.html        estructura, CSP, carga app.js como módulo
estilos.css       estilos (claro y oscuro)
app.js            interfaz; importa ciclo.js y almacen.js
ciclo.js          lógica pura del método (sin DOM, sin red, sin almacenamiento)
textos.js         tabla TEXTOS por modo (mujer/hombre), tablas comunes (TEXTO_ESTADO, CORTO, LECTOR) y textosHoy; sin DOM; app.js la importa y tests/textos.test.mjs la prueba
almacen.js        cifrado + IndexedDB + exportar/importar
sw.js             service worker (sin conexión), mismo patrón que Vigía
manifest.webmanifest, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
tests/ciclo.test.mjs, tests/almacen.test.mjs   (npm test)
```

Todo es JavaScript sin framework, sin dependencias y sin CDN. Módulos ES nativos.

## Formato de datos

Fechas siempre como texto `YYYY-MM-DD` (fecha local de la usuaria). La aritmética de días se hace
en UTC (`Date.UTC`) para no depender de husos ni cambios de hora.

```js
datos = {
  v: 1,
  inicios: ['2026-10-04', '2026-11-01'],   // inicios de regla, ordenados, sin repetidos
  perfil: {
    ciclosEnRango: 'si' | 'no' | 'nose',
    excluido: false,                        // parto/lactancia/hormonal reciente
    modo: 'mujer' | 'hombre',               // opcional al leer (ausente = 'mujer'); validarDatos siempre lo devuelve
    revisado: '2026-11-01'                  // opcional: inicio sobre el que ya se respondió la pregunta
  }
}
```

`perfil.revisado` existe para que la pregunta de parto/lactancia/hormonal no se pierda: si la app se
bloquea o se cierra con el diálogo abierto, al volver a entrar se pregunta otra vez hasta que haya
respuesta (Sí o No).

## Contrato de `ciclo.js`

```js
export const MIN_CICLO = 26, MAX_CICLO = 32, FERTIL_INI = 11, FERTIL_FIN = 17;

export function hoyISO(fecha = new Date())          // 'YYYY-MM-DD' en hora local
export function sumarDias(iso, n)                   // 'YYYY-MM-DD'
export function diasEntre(isoA, isoB)               // entero, B - A

// Ciclos completos a partir de los inicios: [{ inicio, fin, duracion, enRango }]
export function ciclos(inicios)

// Diagnóstico general a la fecha `hoy`:
// { aplica: boolean,
//   motivo: 'ok' | 'sin-inicios' | 'faltan-ciclos' | 'perfil-no' | 'excluido' | 'fuera-de-rango',
//   aviso: null | 'un-ciclo-fuera',           // 1 ciclo fuera de rango en 12 meses
//   fueraUltimoAnio: number,
//   ultimoInicio: string | null }
export function evaluar(datos, hoy)

// Ventana de riesgo alto a la fecha `hoy` (ver la decisión del 1-dic-2026):
// { ini, fin, personal: boolean, ciclos: number, corto: number | null, largo: number | null }
// `ciclos` = ciclos válidos contados; `corto` y `largo` solo si personal.
export function ventana(datos, hoy)

// Estado de un día concreto (hoy o futuro cercano), usando el último inicio <= fecha:
// { fecha, tipo: 'alto' | 'muybajo' | 'bajo' | 'retraso' | 'sin-datos' | 'no-aplica', diaCiclo: number | null }
export function estadoDia(datos, fecha, hoy)

// Días de riesgo muy bajo a la fecha `hoy`: { hastaIni: 8, desde: n }; n = (más corto de la ventana personal, o 26) - 7.
export function diasMuyBajo(datos, hoy)

// Días 1 a 5 del ciclo: el detalle de muy bajo dice "prácticamente cero".
export const DIAS_REGLA_SIN_RIESGO = 5

// Hoy y los n-1 días siguientes (por defecto 8: hoy + 7).
export function proximos(datos, hoy, n = 8)

// ¿Hay que preguntar por parto/lactancia/hormonal? null | { falto }. Mira los ciclos que el inicio
// `iso` (por defecto el último <= hoy) cierra y parte; pregunta si alguno está fuera de 26-32,
// excluido es false y perfil.revisado !== iso. falto: alguno dura más de 32 días.
export function preguntaPendiente(datos, hoy, iso)

// Fecha anotada más cercana a iso (antes o después, distinta de iso) a menos de `umbral` días, o null.
export function inicioCercano(inicios, iso, umbral = 20)

// Inicios ordenados, sin repetidos y <= hoy (los futuros son un error de datos y se ignoran).
export function validos(inicios, hoy)

// Nivel de un día del ciclo: 'alto' | 'muybajo' | 'bajo'. ventana = { ini, fin }, muyBajo = { hastaIni, desde }.
// Lo usan estadoDia y collar.js, para que el collar y la tarjeta nunca discrepen.
export function tipoDiaCiclo(d, ventana, muyBajo)

// Anota un inicio sin tocar el arreglo recibido: { error } | { cercano } | { inicios } (nuevo, ordenado).
// Revisa fecha real y no futura, repetida, tope `max` (almacen.MAX_INICIOS, por defecto 500; no aplica al reemplazar)
// y cercanía (inicioCercano, salvo con { nueva: true } o { reemplaza }). { reemplaza }: cambia esa fecha por iso.
// Usa su propia validación de fecha real: ciclo.js no importa almacen.js.
export function anotar(inicios, iso, hoy, { reemplaza, nueva, max } = {})
```

Reglas de `estadoDia`:
- Primero: si hay un último inicio <= fecha (entre los inicios <= hoy) y diaCiclo > 32, el tipo es
  `'retraso'` con su diaCiclo, aplique o no el método. Sin inicios no hay retraso.
- Si no es retraso y `evaluar` dice que no aplica: `'no-aplica'` (o `'sin-datos'` si el motivo es
  `sin-inicios` o `faltan-ciclos`), con diaCiclo null.
- diaCiclo dentro de `ventana(datos, hoy)` (`ini` a `fin`, por defecto 11-17): `'alto'`; si no, 1 a 8 o desde `diasMuyBajo`
  hasta 32: `'muybajo'`; el resto hasta 32: `'bajo'`; mayor que 32: `'retraso'`.
- El nivel de cada día sale de `tipoDiaCiclo`. En el collar, el día 1 se pinta como regla solo si no es 'alto' (con una ventana
  que empieza en 1 gana el alto).
- Para fechas futuras se usa el último inicio registrado (no se predice la siguiente regla).
  Con una ventana de 7 días esto nunca marca como bajo un día fértil del ciclo siguiente.
- Un inicio con fecha futura es un error de datos: se ignora en `evaluar`.

## Contrato de `collar.js`

```js
// SVG del collar de la tarjeta Hoy. ventana = { ini, fin } (ciclo.ventana); agranda las cuentas de ini a fin.
export function collar(diaCiclo, activo, ventana, muyBajo) // muyBajo = { hastaIni, desde } (ciclo.diasMuyBajo)
```

El collar de la bienvenida usa `ciclo.ventana` y `ciclo.diasMuyBajo` con datos vacíos. Radios: hoy 9, alto 6.5, muy bajo 4.5, bajo 3.5
(el tamaño distingue los niveles, no solo el color).

## Contrato de `textos.js` (parte pura)

```js
export const TEXTO_ESTADO, CORTO, LECTOR   // tablas comunes a los dos modos (LECTOR: lo que leen los lectores de pantalla)
// Lo que muestra la tarjeta de Hoy: { estado, detalle, motivo, ventana }. est = estadoDia de hoy, ev = evaluar, ventana = ciclo.ventana.
// sin-datos y no-aplica usan t.motivo[ev.motivo] como detalle (no hay texto "sin datos" aparte); motivo solo se llena con
// retraso sin método aplicable o con un día bajo entre 8 y 19.
export function textosHoy(modo, est, ev, ventana)
```
La prueba de palabras prohibidas ("seguro", "no hay riesgo", sexo del bebé) recorre TEXTOS y esas tres tablas.

## Contrato de `almacen.js`

```js
// Puras, se prueban en Node (globalThis.crypto existe en Node 22):
export async function cifrar(pin, datos)   // -> sobre v1 { v:1, kdf:'PBKDF2-SHA256', iter, salt, iv, ct } (base64); es el formato de la copia exportada
export async function descifrar(pin, sobre) // -> datos validados; lanza Error('PIN incorrecto') o Error('Archivo no válido')
export function validarDatos(d)             // -> datos normalizados o lanza Error('Archivo no válido')

// Con IndexedDB (base 'ritmo', almacén 'kv', clave 'sobre'):
export async function existe()             // ¿hay datos guardados?
export async function crear(pin, datos)    // guarda un sobre v2 (add: nunca pisa datos), deja la DEK en memoria y
                                           // devuelve el código de recuperación (string 'XXXX-XXXX-XXXX-XXXX-XXXX')
export async function abrir(pin)           // -> datos; deja la DEK en memoria. Si lo guardado es v1, lo abre con
                                           // el PIN y lo migra a v2 en el acto (queda un código pendiente)
export async function recuperar(codigo, nuevoPin) // -> datos. Desenvuelve la DEK con el código, la re-envuelve con el PIN
                                           // nuevo (sal nueva), guarda y deja la sesión abierta; el código sigue sirviendo.
                                           // 'Código incorrecto' (ERR_CODIGO) o 'Código no válido' (ERR_CODIGO_FORMATO)
export async function nuevoCodigo()        // requiere sesión; guarda la envoltura nueva en recNuevo (rec y recOk no se
                                           // tocan) y devuelve el código nuevo; el anterior sigue sirviendo hasta confirmar
export function codigoPendiente()          // código que la interfaz aún no ha mostrado (tras crear, migrar o nuevoCodigo) o null
export function coincideCodigo(texto)      // compara lo escrito con el código pendiente (sin mayúsculas, espacios ni guiones)
export async function confirmarCodigo()   // la usuaria anotó el código completo: recNuevo (si hay) pasa a rec, y recOk = true
export async function guardar(datos)       // re-cifra solo `datos` con la DEK (iv nuevo); las envolturas no cambian
export function cerrar()                   // olvida la DEK y el código pendiente
export async function borrarTodo()
export async function exportarBlob(datos, frase) // Blob JSON: cifrar(frase, datos) v1 con ITER; frase validada
export async function importar(file, frase)  // valida tamaño (<= 1 MB), descifra con la frase,
                                             // guarda con la sesión abierta (el PIN y el código no cambian), -> datos
export function validarFrase(frase)          // true si tiene 12 a 200 caracteres (cuenta caracteres reales, no bytes)
export function avisoFrase(frase)            // null o texto de advertencia (frase de una sola palabra o solo dígitos); no bloquea
export async function actualizar(cambiar)    // dentro del candado lee los datos del disco, aplica cambiar(datos) (devuelve los nuevos o lanza) y guarda; devuelve los nuevos
export const ERR_FRASE                       // 'Frase incorrecta' (fallo de AES-GCM al importar)
```

### Formato guardado (v2) y código de recuperación

Decisión de Ricardo (1-dic-2026): el PIN ya no cifra los datos directamente. Los datos se cifran con
una llave de datos (DEK) aleatoria de 32 bytes, y la DEK se guarda envuelta dos veces: una con la
llave derivada del PIN y otra con la llave derivada de un código de recuperación.

```js
{ v: 2,
  datos: { iv, ct },                                   // AES-GCM-256 con la DEK
  pin:   { kdf:'PBKDF2-SHA256', iter, salt, iv, ct },  // DEK envuelta (AES-GCM) con la llave derivada del PIN
  rec:   { kdf:'PBKDF2-SHA256', iter, salt, iv, ct } } // DEK envuelta con la llave derivada del código
```

- Cada envoltura usa PBKDF2-SHA256 con 600 000 iteraciones, sal propia de 16 bytes e IV nuevo de 12
  bytes; `ct` mide 48 bytes (32 de la DEK y 16 de la etiqueta GCM). `datos.iv` es de 12 bytes y se
  renueva en cada guardado.
- Código: 20 caracteres del alfabeto `ABCDEFGHJKMNPQRSTVWXYZ23456789` (sin 0, O, 1, I, L, U), elegidos
  con `crypto.getRandomValues` y rechazo de bytes fuera de rango (sin sesgo de módulo), mostrados en 5
  grupos de 4 con guiones (unos 98 bits). Para derivar la llave se pasa a mayúsculas y se quitan
  guiones y espacios; si no queda de 20 caracteres del alfabeto, 'Código no válido'.
- La DEK es una `CryptoKey` AES-GCM extraíble que nunca sale de `almacen.js` (hace falta para
  re-envolverla al recuperar o crear un código nuevo). Ni el PIN, ni el código, ni la DEK se guardan en claro.
- La sesión guarda la DEK y el último sobre escrito. `guardar` solo cambia `datos`.
- Escrituras: `guardar`, `nuevoCodigo`, `confirmarCodigo`, `recuperar`, `abrir` (incluida la migración) e `importar`
  pasan por un candado (`navigator.locks` con el nombre 'ritmo-sobre'; si no existe, una cola de promesas en el módulo).
  Dentro del candado se lee el sobre de IndexedDB y el cambio se aplica sobre esa copia, no sobre la de la sesión, así que
  dos pestañas o dos llamadas seguidas no se pisan. Si el disco está vacío (otra pestaña borró todo) lanza 'Almacén bloqueado'
  y no escribe. Si el disco ya es v2, `abrir` sigue por la rama v2 en vez de migrar otra vez.
- Campos v2: `recOk` (booleano, obligatorio) y `recNuevo` (opcional, una envoltura válida). `nuevoCodigo` solo escribe
  `recNuevo`; `confirmarCodigo` lo pasa a `rec` y lo borra. Si se abre con un `recNuevo` sin confirmar, se descarta y el
  `rec` anterior sigue sirviendo. `confirmarCodigo` no promueve un `recNuevo` que no sea el que mostró esta sesión.
- La DEK no rota al crear un código nuevo ni al cambiar el PIN: solo cambian las envolturas. Por eso el código anterior
  deja de servir en este teléfono, pero una copia de la base de datos hecha antes se podría seguir abriendo con el código
  viejo (su envoltura de la misma DEK sigue ahí). Rotar la DEK y re-cifrar los datos cerraría ese caso; no está hecho.
- Validación estricta del sobre v2 (objeto plano, base64 estricto, sal de 16, iv de 12, iter entre
  100 000 y 2 000 000, ct de 48 en las envolturas); cualquier cosa rara es 'Archivo no válido'.
- Migración: un sobre v1 (llave derivada del PIN, el formato anterior) se abre con el PIN y se reescribe
  como v2 en la misma llamada a `abrir`; `codigoPendiente()` trae el código nuevo y la interfaz lo muestra.
- Quien tenga el teléfono y el código puede abrir los datos igual que con el PIN: el código debe
  guardarse en papel, fuera del teléfono.
- Los intentos con código incorrecto cuentan en el mismo contador y la misma espera que los del PIN
  (el contador vive en localStorage: frena a la persona, no a quien copie la base de datos; ahí lo que protege es PBKDF2).

Copia cifrada con frase (decisión de Ricardo, 1-dic-2026): el PIN solo protege el uso diario
dentro del teléfono. La copia que sale del teléfono se cifra con una frase aparte de 12 caracteres
o más, porque con 6-8 dígitos un archivo robado se descifra en horas con una tarjeta gráfica.
La frase no se guarda en ningún lado. `exportarBlob` e `importar` exigen sesión abierta.

- La copia exportada sigue siendo un sobre v1: PBKDF2-SHA256 con 600 000 iteraciones, sal de 16 bytes,
  AES-GCM 256 con IV de 12 bytes nuevo, y la llave sale de la frase.
- PIN: solo dígitos, de 6 a 8. Protege el uso diario dentro del teléfono; la copia exportada usa una frase aparte. La validación de formato vive en la interfaz; `cifrar` rechaza un PIN vacío.
- `perfil.modo`: opcional; si viene debe ser 'mujer' u 'hombre' (otra cosa es 'Archivo no válido'); la salida siempre lo incluye, con 'mujer' si faltaba.
- `validarDatos`: `v === 1`; `inicios` arreglo de fechas `YYYY-MM-DD` reales (no 2026-02-30),
  máximo 500; `perfil.ciclosEnRango` en el conjunto permitido; `perfil.excluido` booleano; `perfil.revisado` opcional, fecha real si viene.
  Devuelve copia ordenada y sin repetidos. Ignora campos extra.
- Nunca se guarda el PIN, el código de recuperación ni la DEK en claro en ningún almacenamiento.

## Interfaz (`index.html`, `app.js`, `estilos.css`)

Pantallas:
1. Bienvenida (solo la primera vez): qué es, aviso de ventana corta (11-17, sin efectividad medida), no protege de ITS, no reemplaza a
   un profesional, los datos no salen del teléfono. Botón "Entendido".
1b. ¿Quién usa Ritmo? (`p-modo`): dos botones grandes, "Soy mujer: llevo mi ciclo" y "Soy hombre: llevo el ciclo de mi pareja".
   Lo elegido se guarda en memoria (`state.modo`) y se escribe en `perfil.modo` al crear el almacén y al responder las preguntas.
   Si se cierra la app antes de crear el PIN, vuelve a preguntar. Las pantallas de PIN, código de recuperación y bloqueo usan textos neutros.
   Todos los textos que cambian por modo viven en `textos.js` (`TEXTOS`) y se leen con `t(clave)` en app.js. Nunca "seguro", "no hay riesgo" ni nada sobre el sexo del bebé.
2. Crear PIN: 6 a 8 dígitos, confirmar, aviso "Si olvidas el PIN, podrás entrar con tu código de recuperación. Sin PIN y sin código, los datos no se pueden recuperar."
   2b. Tu código de recuperación (`p-codigo`): se muestra tras crear el PIN, tras migrar un almacén v1 al abrir y tras
   "Crear un código de recuperación nuevo". Explica para qué sirve, que se anota en papel fuera del teléfono y que quien
   lo tenga con el teléfono abre los datos. Pide escribir el código completo (se compara sin distinguir mayúsculas, espacios ni guiones) y "Ya lo anoté"
   llama a `confirmarCodigo()` y borra el código de la pantalla. Si es el primer código y se bloquea o se cierra antes de
   confirmar, al volver a abrir se genera otro y se muestra de nuevo. Si es un código nuevo desde Ajustes, se descarta y
   el anterior sigue sirviendo.
3. Tres preguntas: fecha de inicio de la última regla (no futura), ¿tus ciclos duran entre 26 y 32
   días? (sí / no / no sé), ¿tuviste un parto en los últimos meses, estás dando pecho o dejaste
   pastillas, inyección, implante o DIU hormonal hace menos de 3 meses? (sí / no).
4. Bloqueo: pide el PIN cada vez que se abre y tras 5 minutos en segundo plano. "Olvidé mi PIN" abre un diálogo:
   "Usar mi código de recuperación" (código, PIN nuevo, repetir PIN) o "Borrar todo" (confirmación escribiendo BORRAR).
   Un código incorrecto cuenta como un PIN incorrecto en el contador de intentos.
5. Hoy: tarjeta grande con el estado de hoy y el día del ciclo, lista de los 7 días siguientes,
   botón principal "Me vino hoy" y opción "Fue otro día" con selector de fecha. Muestra el aviso si
   lo hay y, si no aplica, el motivo en palabras simples y la sugerencia de otro método.
6. Calendario: mes con navegación; marca inicios registrados, estados pasados según los inicios y
   hasta 7 días hacia adelante (después, sin predicción). Lista de inicios con opción de borrar uno
   (con confirmación) y otra de cambiar su fecha (abre el diálogo de fecha precargado y reemplaza esa
   fecha; valida igual: real, no futura, no repetida; sin la pregunta de cercanía).
7. Ajustes: sección "Quién usa Ritmo" (cambiar de modo guarda sin perder datos; en modo hombre, "Cambiar de pareja"), cambiar respuestas del perfil, exportar copia cifrada, importar copia, bloquear,
   crear un código de recuperación nuevo (confirma que el anterior deja de servir en este teléfono cuando se anote el nuevo), borrar todo (confirmación escribiendo "BORRAR").
   - Exportar: diálogo que pide la frase dos veces (12 caracteres o más), con el aviso "sin esta
     frase la copia no se puede abrir; no la guardes junto a la copia".
   - Si `almacen.avisoFrase` devuelve texto (frase de una palabra o solo dígitos), se añade al mensaje de "Copia exportada" sin bloquear.
   - Importar: archivo + frase de la copia; confirma que reemplaza los datos actuales; el PIN sigue igual.
8. Pregunta tras ciclo fuera de rango: al registrar o corregir un inicio que deja un ciclo completo
   fuera de 26-32, un diálogo pregunta "¿Tuviste un parto, estás dando pecho o dejaste un
   anticonceptivo hormonal hace menos de 3 meses?". Sí → `perfil.excluido = true` y se guarda.
   No → nada. Si el ciclo pasa de 32 días, el diálogo también dice "¿Te faltó anotar una regla?
   Si es así, agrégala en el calendario".
9. Corregir una fecha mal anotada: `inicioCercano(inicios, iso, umbral = 20)` devuelve la fecha anotada más
   cercana a `iso` (antes o después, distinta de `iso`) si está a menos de 20 días, o null. Un ciclo de menos
   de 20 días casi nunca es real. Con "Me vino hoy" o "Fue otro día", si hay una fecha cercana la app no
   guarda y abre `dlg-corregir`: "Cambiar la fecha" (primario) reemplaza la vieja por la nueva y confirma
   "Fecha cambiada"; "Es una regla nueva" sigue el flujo normal; "Cancelar" no guarda nada. La pregunta de
   parto o lactancia solo sale si, ya corregido, el ciclo resultante sigue fuera de 26-32. Textos por modo
   en `textos.js`.

Escrituras sobre el disco: todas las escrituras de app.js (`persistir`) pasan por `almacen.actualizar(cambiar)`, donde
`cambiar` recibe los datos que hay en el disco y devuelve los nuevos (agregar, cambiar o borrar un inicio, perfil, modo, cambiar de
pareja, responder la pregunta de parto). `state.datos` es lo que devuelve. Así dos pestañas abiertas no se pisan. Si la app se
bloqueó mientras guardaba, no se asigna nada. `registrarInicio` decide con `ciclo.anotar` sobre `state.datos` (para preguntar la
cercanía sin guardar) y vuelve a aplicar `anotar` con `nueva: true` sobre los datos del disco, por si otra pestaña ya anotó esa fecha.

La pregunta de parto, lactancia u hormonal (`dlg-excluido`) solo se cierra con Sí o No: el evento `cancel` (Escape, Atrás) se anula
con `preventDefault`. El cierre por bloqueo (`returnValue` vacío) deja la pregunta pendiente. Limitación del navegador: un segundo
Escape sin tocar nada puede cerrar el diálogo sin pasar por `cancel`; entonces cuenta como pendiente y se vuelve a preguntar al entrar.

Requisitos:
- Estado con color y texto siempre; nunca solo color. Contraste WCAG 2.1 AA en claro y oscuro.
- Todo usable con teclado, foco visible, etiquetas en cada control, `aria-live` para cambios de
  estado, objetivos táctiles de 44 px o más, `prefers-reduced-motion`.
- Datos de la usuaria solo con `textContent`, nunca `innerHTML`.
- CSP en `<meta>`: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
  connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- Sin estilos ni scripts en línea (por la CSP).
- Funciona con un servidor local estático (`node tools/servir.mjs 8097`), no desde `file://`.

## Publicación

En una organización de GitHub propia (`ritmo-app.github.io` o el nombre que elija Ricardo), nunca
en la cuenta de Vigía: el mismo origen compartiría IndexedDB, localStorage y caché con otras apps.
Cambiar `VERSION` en sw.js en cada publicación.
