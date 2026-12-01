# Ritmo

App web instalable (PWA) que le dice a una mujer qué días tiene riesgo alto o bajo de embarazo según el
calendario de su ciclo (válido con ciclos de 26 a 32 días).
Ritmo marca como días de riesgo alto del 11 al 17 de cada ciclo. Es una ventana más corta que la del Método de Días Fijos (días 8 a 19), que es la que se estudió. Con esta ventana el riesgo de embarazo es mayor y no hay una cifra de efectividad medida. Los días 8, 9, 10 y 18 y 19 también pueden ser fértiles.
Funciona sin internet, no tiene cuenta ni servidor, y los datos se guardan cifrados en el propio teléfono.

[English below](#english)

## Lo que hay que saber antes de usarla

- La ventana de riesgo alto (días 11 a 17) es más corta que la estudiada, así que el riesgo de embarazo
  es mayor y no hay una cifra de efectividad medida. La app nunca dice "seguro", dice "riesgo bajo".
- Con 6 ciclos anotados en el último año, Ritmo calcula la ventana con el ciclo más corto menos 18 y el
  más largo menos 11 (método del calendario); antes usa los días 11 a 17. El método del calendario
  también tiene margen de error.
- No protege de infecciones de transmisión sexual.
- No sirve con ciclos fuera de 26 a 32 días, después de un parto, durante la lactancia ni al dejar un
  anticonceptivo hormonal. En esos casos la app muestra "el método no aplica ahora".
- Es un proyecto personal. No reemplaza a un profesional de salud.

## Cómo funciona

- Se anota solo el primer día de cada regla ("Me vino hoy").
- La pantalla principal muestra hoy y los 7 días siguientes, con color y texto.
- Si en 12 meses hay más de un ciclo fuera de 26 a 32 días, el método deja de aplicar. Si pasan más de
  32 días sin regla, la app sugiere una prueba de embarazo.
- Cuando un ciclo se sale del rango, vuelve a preguntar por parto, lactancia o anticonceptivos hormonales.

## Privacidad

- Los datos viven en IndexedDB, cifrados con AES-GCM de 256 bits y una llave derivada del PIN con
  PBKDF2-SHA256 (600 000 iteraciones), usando la Web Crypto API del navegador. El PIN no se guarda.
- Si se olvida el PIN, los datos no se pueden recuperar.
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
| `almacen.js` | Cifrado, IndexedDB, exportar e importar |
| `app.js`, `index.html`, `estilos.css` | Interfaz |
| `sw.js` | Funcionamiento sin conexión |

## Licencia

MIT. Ver [LICENSE](LICENSE).

---

## English

Ritmo is an offline-first PWA (in Spanish) for cycle-based pregnancy risk:
with cycles between 26 and 32 days long, it shows high-risk days 11 to 17, a shorter window than the studied Standard Days Method (8 to 19); pregnancy risk is higher and there is no measured effectiveness figure. There is no account and
no server; data is encrypted on the device with a PIN (PBKDF2-SHA256, 600k iterations, AES-GCM), and
exported backups use a separate passphrase.

With 6 logged cycles from the last year, the window is computed from your own cycles with the
calendar method (shortest cycle minus 18, longest cycle minus 11); before that it uses days 11 to 17.
The calendar method also has a margin of error. Days 8, 9, 10, 18 and 19 can also be fertile. The app never says "safe". It does not
protect against sexually transmitted infections and does not replace medical advice. The app checks
when the method stops applying (cycles out of range, postpartum, breastfeeding, recent hormonal
contraception) and suggests a pregnancy test after 32 days without a period.

No framework, no dependencies. Run `npm test` for the tests (Node 22) and `node tools/servir.mjs 8097`
to serve it locally. Design rules and module contracts are in [DISEÑO.md](DISEÑO.md) (Spanish).
