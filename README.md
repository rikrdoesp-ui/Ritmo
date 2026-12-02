# Ritmo

App web instalable (PWA) que dice qué días hay riesgo alto o bajo de embarazo según el
calendario del ciclo (válido con ciclos de 26 a 32 días). La usa una mujer para su propio ciclo, o un hombre para el de su pareja.
Ritmo marca como días de riesgo alto del 11 al 17 de cada ciclo. Es una ventana más corta que la del Método de Días Fijos (días 8 a 19), que es la que se estudió. Con esta ventana el riesgo de embarazo es mayor y no hay una cifra de efectividad medida. Los días 8, 9, 10 y 18 y 19 también pueden ser fértiles.
Funciona sin internet, no tiene cuenta ni servidor, y los datos se guardan cifrados en el propio teléfono.

[English below](#english)

## Lo que hay que saber antes de usarla

- La ventana de riesgo alto (días 11 a 17) es más corta que la estudiada, así que el riesgo de embarazo
  es mayor y no hay una cifra de efectividad medida. La app nunca dice "seguro", dice "riesgo bajo".
- Con 6 ciclos anotados en el último año, Ritmo calcula la ventana con el ciclo más corto menos 18 y el
  más largo menos 11 (método del calendario); antes usa los días 11 a 17. El método del calendario
  también tiene margen de error.
- Hay un nivel "riesgo muy bajo": días 1 a 8 y los últimos 8 del ciclo (desde el ciclo más corto menos 7; con la
  ventana general, del 19 al 32), fuera de la ventana de riesgo alto. En los días de la regla (1 a 5) el riesgo es
  prácticamente cero; en los demás días de riesgo muy bajo no es cero.
- No protege de infecciones de transmisión sexual.
- No sirve con ciclos fuera de 26 a 32 días, después de un parto, durante la lactancia ni al dejar un
  anticonceptivo hormonal. En esos casos la app muestra "el método no aplica ahora".
- Hay dos modos, "Soy mujer" y "Soy hombre" (se elige al empezar y se cambia en Ajustes). Solo cambian los textos: el cálculo, el
  cifrado y las advertencias son los mismos. Ritmo sigue a una sola persona a la vez; en modo hombre, "Cambiar de pareja" (Ajustes) borra
  los inicios y las respuestas de la pareja actual y vuelve a las preguntas iniciales, y conserva el PIN y el código de recuperación.
- Es un proyecto personal. No reemplaza a un profesional de salud.

## Cómo funciona

- Se anota solo el primer día de cada regla ("Me vino hoy").
- La pantalla principal muestra hoy y los 7 días siguientes, con color y texto.
- Si en 12 meses hay más de un ciclo fuera de 26 a 32 días, el método deja de aplicar. Si pasan más de
  32 días sin regla, la app sugiere una prueba de embarazo.
- Cuando un ciclo se sale del rango, vuelve a preguntar por parto, lactancia o anticonceptivos hormonales.

## Privacidad

- Los datos viven en IndexedDB, cifrados con AES-GCM de 256 bits y una llave de datos aleatoria. Esa
  llave se guarda envuelta dos veces, con una llave derivada del PIN y con otra derivada de un código de
  recuperación (PBKDF2-SHA256, 600 000 iteraciones cada una), usando la Web Crypto API del navegador.
  Ni el PIN ni el código se guardan.
- Al crear el PIN la app muestra un código de recuperación de 20 caracteres (5 grupos de 4). Sirve para
  entrar si se olvida el PIN y elegir uno nuevo. Hay que anotarlo en papel y guardarlo fuera del teléfono:
  quien tenga el código y el teléfono puede abrir los datos. En Ajustes se puede crear uno nuevo; el
  anterior deja de servir. Sin PIN y sin código, los datos no se pueden recuperar.
- Los datos guardados con la versión anterior (sin código) se pasan al formato nuevo al abrirlos con el
  PIN, y la app muestra el código nuevo en ese momento.
- La copia que se exporta va cifrada con una frase aparte, de 10 caracteres o más, porque un PIN de
  6 dígitos no resiste un ataque con tarjeta gráfica sobre un archivo robado.
- Ninguna petición sale del dispositivo: la CSP solo permite cargar archivos del mismo sitio.

## Desarrollo

JavaScript sin framework ni dependencias, con módulos ES nativos. Requiere Node 22 para las pruebas y
el servidor local.

```
npm test
node tools/servir.mjs 8097
```

Después se abre http://localhost:8097. Las reglas del método y los contratos entre módulos están en
[DISEÑO.md](DISEÑO.md). En cada publicación hay que cambiar `VERSION` en `sw.js`.

| Archivo | Qué hace |
|---|---|
| `ciclo.js` | Lógica pura del método |
| `textos.js` | Textos por modo (mujer y hombre) |
| `almacen.js` | Cifrado, IndexedDB, exportar e importar |
| `app.js`, `index.html`, `estilos.css` | Interfaz |
| `sw.js` | Funcionamiento sin conexión |

## Licencia

MIT. Ver [LICENSE](LICENSE).

---

## English

Ritmo is an offline-first PWA (in Spanish) for cycle-based pregnancy risk, used either by a woman for her own cycle or by a man for his partner's (two text modes; the logic is identical, and it tracks one person at a time):
with cycles between 26 and 32 days long, it shows high-risk days 11 to 17, a shorter window than the studied Standard Days Method (8 to 19); pregnancy risk is higher and there is no measured effectiveness figure. There is no account and
no server; data is encrypted on the device with a random data key (AES-GCM) that is stored wrapped
twice, once under a key derived from the PIN and once under a key derived from a 20-character recovery
code (PBKDF2-SHA256, 600k iterations each). The code is shown when the PIN is created: write it down and
keep it away from the phone, because anyone with the code and the phone can open the data. If the PIN is
forgotten, the code lets you choose a new one; without PIN and code the data cannot be recovered.
Exported backups use a separate passphrase.

With 6 logged cycles from the last year, the window is computed from your own cycles with the
calendar method (shortest cycle minus 18, longest cycle minus 11); before that it uses days 11 to 17.
The calendar method also has a margin of error. Days 8, 9, 10, 18 and 19 can also be fertile. There is also a "very low risk" level: days 1 to 8 and the last 8 days of the cycle (shortest cycle minus 7; days 19 to 32 with the general window), outside the high-risk window. On period days (1 to 5) the risk is practically zero; on the other very-low days it is not zero. The app never says "safe". It does not
protect against sexually transmitted infections and does not replace medical advice. The app checks
when the method stops applying (cycles out of range, postpartum, breastfeeding, recent hormonal
contraception) and suggests a pregnancy test after 32 days without a period.

No framework, no dependencies. Run `npm test` for the tests (Node 22) and `node tools/servir.mjs 8097`
to serve it locally. Design rules and module contracts are in [DISEÑO.md](DISEÑO.md) (Spanish).
