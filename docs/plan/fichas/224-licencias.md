# Ficha 224: Licencias de código abierto dentro de la app

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 224
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 65, sobre `main` en c29ceb7. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Ajustes › Acerca de (`components/chat/settings/AboutPanel.tsx`, diseño 223) tiene la fila «Licencias de código abierto» con «MIT o Apache-2.0, a tu elección». Es la licencia **de Ledger Chat**: la fila abre `NOTICE` en GitHub (`LICENSES_URL`). No hay ninguna lista de lo que usamos de terceros.
- `package-lock.json` (lockfileVersion 3) declara cada paquete instalado con su `version`, su `license` (casi siempre) y si es solo de desarrollo (`dev` o `devOptional`). El 23-12-2026: 2.759 entradas que no son de desarrollo; 50 sin `license`.
- El Dockerfile instala con `npm ci` desde ese archivo y construye con `npx next build`; el workflow «UI screenshots» construye con `npm run build`.

## 2. Qué hace

- La fila «Licencias de código abierto» de Acerca de pasa a abrir, en el mismo panel, la pantalla «Licencias de código abierto»: «Código abierto que usamos», cuántos paquetes son, un campo «Buscar» y la lista (nombre, versión y la licencia que declara cada paquete).
- Debajo, una tarjeta con la licencia de Ledger Chat («MIT o Apache-2.0, a tu elección»), que sigue abriendo `NOTICE`.
- La búsqueda filtra por nombre o por licencia, sin distinguir mayúsculas. Se dibujan 100 resultados y «Mostrar más» añade 200 cada vez (unos 2.700 paquetes no se dibujan de golpe en un móvil).
- Estados:
  - **Cargando:** bloques grises quietos, sin brillo.
  - **Error** (sin conexión, o una compilación sin la lista, como `next dev`): «No se pudo cargar la lista» y el enlace a la licencia de Ledger Chat, que sigue abajo.
  - **Sin resultados:** «Ningún paquete coincide con «…»».
  - **Sin licencia declarada:** la fila dice «No declarada», nunca una licencia supuesta.
- Casos límite: dos versiones del mismo paquete son dos filas; un archivo con otra forma, con más de 10.000 entradas o con textos de más de 214 caracteres se descarta (error), no se dibuja a medias.

## 3. Datos

- `scripts/oss-licenses.mjs` lee `package-lock.json` y escribe `public/oss-licenses.json`: `{ source: "package-lock.json", count, packages: [[nombre, versión, licencia|null], …] }`, ordenado por nombre y versión, sin duplicados, **sin** paquetes de desarrollo (`dev`, `devOptional`) ni enlaces locales.
- Se genera en el build: un paso `RUN node scripts/oss-licenses.mjs` del Dockerfile antes de `npx next build`, y `prebuild` en `package.json` para `npm run build`. El archivo está en `.gitignore`: nunca se queda viejo en el repositorio.
- Nada en Prisma, en el canal de sincronización ni en XMTP. No guarda nada en el dispositivo.

## 4. API

Ninguna ruta nueva. El archivo es estático, del mismo origen, y se pide solo al abrir la pantalla (`fetch('/oss-licenses.json')`).

## 5. Privacidad

- Qué sale del dispositivo: una petición de un archivo estático, sin sesión ni datos de la persona. Nuestro servidor ve lo mismo que con cualquier otro archivo de la web (la IP en sus registros de acceso). No se guarda nada nuevo: la pantalla 220 no cambia.
- XMTP y las demás personas: nada.
- La lista enseña las versiones exactas de lo que usamos. Ya son públicas: el repositorio y su `package-lock.json` lo son.

## 6. Ajustes

Ninguno nuevo.

## 7. Tests y criterio de aceptación

`test/unit/settings/licenses-board-224.test.ts`:
- `licensesFromLock()`: quita la raíz, `dev`, `devOptional` y los enlaces; saca el nombre de la ruta `node_modules/…` (también en paquetes anidados y con ámbito `@x/y`); une duplicados; ordena; deja `null` cuando no hay licencia; con el `package-lock.json` real, salen `next`, `react` y `@xmtp/browser-sdk` con su licencia y no sale `vitest`.
- `parseLicenses()`: acepta la forma buena y descarta otra forma, un tipo incorrecto, más de 10.000 entradas y textos demasiado largos.
- `filterLicenses()`: vacío = todo; por nombre o por licencia; sin distinguir mayúsculas; espacios recortados.
- El panel: textos por `t()`, cargando, error, sin resultados, «No declarada», «Mostrar más», nada que dependa del hover, nada en bucle, sin colores fuera de los tokens; Acerca de abre el panel; el Dockerfile y `prebuild` generan el archivo antes del build; `.gitignore` lo excluye.

Aceptación: en el harness `/chat?e2e=settings` de una compilación con `npm run build`, Acerca de › Licencias de código abierto muestra el número de paquetes y la lista, y «react» en el campo de búsqueda deja solo los paquetes de React.

## 8. Textos del tablero que cambian

- El tablero muestra solo nombre y licencia. La pantalla añade la versión: dos versiones del mismo paquete pueden tener licencias distintas.
- El tablero no tiene la licencia de Ledger Chat; la fila de Acerca de la tenía y no se pierde (NORMA §1.6): va en una tarjeta debajo de la lista.
- `[LISTA COMPLETA GENERADA DESDE package-lock.json]` del tablero es justo lo que hace: no queda ningún marcador.

## 9. Riesgos y lo que no se hace

- No se muestra el texto completo de cada licencia: `package-lock.json` no lo lleva y copiarlo de `node_modules` haría el archivo diez veces mayor. La pantalla dice que la licencia es la que declara cada paquete.
- La licencia la declara cada paquete; no la comprobamos. Una licencia «SEE LICENSE IN …» se muestra tal cual.
- En `next dev` no hay lista (no hay build): la pantalla sale en su estado de error.
