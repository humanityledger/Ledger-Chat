# Ficha 048: Novedades dentro de la app

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 048
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 56, sobre `main` en acdc001. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- El registro de cambios existe y es público: `RELEASES` en `lib/docs/pages/changelog.ts` (lo más nuevo primero, cada cambio con su clase `new`, `improved`, `fixed` o `security`), publicado en `/docs/changelog` por `releaseBlocks()`.
- Sus traducciones existen: los diccionarios de la documentación `lib/i18n/docs/{es,ru,de,zh}.json` tienen cada título de entrega y cada línea `**Kind.** texto` (`test/unit/i18n/docs-coverage.test.ts` lo exige). Solo se leen en el servidor (`lib/docs/i18n-server.ts`).
- En la app no hay ninguna pantalla de novedades. `LedgerUpdatesTab` son las Historias, no esto. Ajustes › Acerca de (`components/chat/settings/AboutPanel.tsx`, diseño 223) tiene versión, términos, privacidad, código fuente, licencias y auditoría externa.

## 2. Qué hace

- Ajustes › Acerca de gana una fila «Novedades» («Lo último de Ledger Chat»). Al tocarla, el mismo panel muestra las **tres entregas más recientes** del registro: la fecha de cada una, su nota si la tiene, y cada cambio con su clase en icono y palabra (Nuevo, Mejorado, Corregido, Seguridad) y su texto. Los enlaces del texto (`[etiqueta](/ruta)`) se abren; solo rutas del propio sitio y enlaces `https`.
- Abajo, «Ver todo el historial de cambios» abre `/docs/changelog`. «Volver» regresa a Acerca de.
- Estados:
  - **Cargando:** bloques grises quietos, sin brillo.
  - **En inglés:** se dibuja al momento desde `RELEASES`, sin ninguna petición.
  - **En otro idioma:** se pide la traducción a `GET /api/docs/whats-new`. Si la petición falla (sin conexión, sesión caducada, límite), se muestra el texto en inglés con la nota «Se muestra en inglés: no se pudo cargar la traducción».
  - **Error:** si ni siquiera se puede cargar el módulo (sin conexión y sin la parte de la app en caché), «No se pudieron cargar las novedades» y el enlace al historial completo.
  - **Vacío:** si el registro no tuviera entregas, «Todavía no hay novedades».
- Casos límite: una entrega sin cambios no se dibuja vacía (se omite); una línea traducida sin el prefijo `**…**` conserva la palabra inglesa de su clase; una respuesta del servidor con otra forma se descarta y se usa el inglés.

## 3. Datos

Ninguno nuevo. Todo sale de `RELEASES` (código) y de los diccionarios de la documentación (código). Nada en Prisma, en el canal de sincronización ni en XMTP. No guarda nada en el dispositivo.

## 4. API

`GET /api/docs/whats-new?locale=<es|ru|de|zh|en>`:
- `requireWallet(req)` (la pantalla está dentro de la app, con sesión) y `checkRateLimit` por cartera e IP (`getClientIP(req)`), 30 por minuto.
- `locale` validado con `normalizeLocale`; otro valor cuenta como inglés.
- Respuesta: `{ locale, releases: [{ id, title, note?, changes: [{ kind, label, text }] }] }`, con `Cache-Control: private, max-age=300`.
- IDOR: no hay datos de nadie. La ruta devuelve lo mismo a cualquier sesión válida, y es lo mismo que ya publica `/docs/changelog` a cualquiera.

## 5. Privacidad

- Qué sale del dispositivo: en inglés, nada. En otro idioma, una petición con la sesión de siempre y el idioma elegido.
- Qué ve nuestro servidor: que una sesión pidió las novedades en un idioma, como cualquier otra petición con sesión (IP para el límite de frecuencia, como en las demás rutas). No se guarda nada nuevo, así que la pantalla 220 no cambia.
- XMTP y las demás personas: nada.

## 6. Ajustes

Ninguno nuevo.

## 7. Tests y criterio de aceptación

`test/unit/settings/whats-new-board-048.test.ts`:
- `whatsNew()` devuelve las tres entregas más nuevas en el orden del registro, y cada línea que compone es exactamente la de `releaseBlocks()` (si no, el diccionario no la encontraría).
- Con el diccionario español real, todas las líneas de las tres entregas salen traducidas y con su palabra de clase en español; con un traductor que no conoce una línea, queda la palabra inglesa.
- `splitChangeLine` acepta el punto chino «。» y una línea sin prefijo.
- `segments()`: rutas del sitio y `https` son enlaces; `javascript:`, `http:` y rutas `//otro.sitio` quedan como texto.
- `parseWhatsNew()` descarta formas incorrectas, clases desconocidas y textos de más de 2.000 caracteres.
- La ruta usa `requireWallet`, `getClientIP` y `checkRateLimit`, valida el idioma y no lee ninguna cabecera de dirección.
- El panel: textos por `t()`, estados de carga, error, vacío y en inglés, clase con icono y palabra, nada que dependa del hover, nada en bucle, un enlace a `/docs/changelog`, y la fila «Novedades» en Acerca de.

Aceptación: en el harness `/chat?e2e=settings`, Acerca de › Novedades muestra las tres entregas de `RELEASES` y el enlace al historial, sin ninguna petición de red.

## 8. Textos del tablero que cambian

- El tablero da a cada novedad un titular («Compartir desde otras apps») y un texto. El registro no tiene titulares: cada cambio es una frase con su clase. La pantalla muestra la clase (icono y palabra) en lugar del titular.
- El tablero fecha cada novedad. El registro fecha cada entrega; la fecha va una vez por entrega.
- Los ejemplos del tablero («Versión mínima para pagar», «Nuevo logo») son de otras fechas; la pantalla muestra lo que diga el registro.

## 9. Riesgos y lo que no se hace

- No es un aviso que salte solo al actualizar la app («qué hay de nuevo» al abrir): eso necesitaría guardar qué versión vio cada persona y decidir cuándo interrumpir. Queda fuera.
- No hay contador ni punto de «nuevo» en la fila: nada de puntos de color (NORMA).
- El texto lo escribe quien escribe el registro: la regla de `changelog.ts` (efecto en quien usa la app, sin superlativos) sigue valiendo, y `check-forbidden-copy` lo revisa.
- Ruso, alemán y chino son los del diccionario de la documentación, traducidos a máquina.
