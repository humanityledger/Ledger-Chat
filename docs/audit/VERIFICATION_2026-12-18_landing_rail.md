# Verificación 18-dic-2026: landing, franja de redes y primera pantalla

Rama: `claude/landing-rail-hero` · A petición del operador ("pulido del sistema de diseño" y "logos reales de socios").

## Qué cambia

1. **Franja de redes** (`SiteLanding.tsx`, `site.module.css`): los dos párrafos centrados `.builtOn` pasan a una lista `<dl class="rail">` con una columna de etiqueta (mono, mayúsculas) y los nombres en una sola línea, separados por filetes. Por debajo de 640 px la etiqueta va arriba y los nombres en dos columnas iguales: ya no queda "Nemi" ni "Noir / Ethereum" sueltos en una línea.
2. **Logos**: solo los permitidos por `public/brand/README.md`. Se añade el diamante de Ethereum desde `BRAND_FILES.ethereum`, junto a la palabra y al tamaño del texto. ZKPassport sigue igual. Aztec sigue en texto (decisión D-1, `BRAND_FILES.aztec` es `null`). XMTP, Noir y Nemi siguen en texto: no hay archivos ni condiciones de uso registradas.
3. **Primera pantalla**: en pantallas de 981 px de ancho o más y menos de unos 1020 px de alto, el espacio sobre el hero baja hasta 40 px, de modo que el selector "Who is looking" entra en la primera pantalla de un portátil de 1440 × 900.
4. **Sistema**: escala de espaciado `--s-1`…`--s-11` (base 4 px) y duraciones `--dur-1`/`--dur-2`; las reglas nuevas las usan. Estados de botón: anillo de foco visible, tono al pulsar, estado deshabilitado y hover solo con puntero que puede hacer hover.

No se tocan: `AmbientField` (fondo), el fondo del hero, `HeroConversation`, `Phones`, `PhotoMockup`, `DuoFold` ni `IdentityShowcase`. Ningún texto nuevo: se reutilizan las mismas claves de traducción.

## Evidencia

- Maqueta del hero y de la franja con el CSS real de antes y de después en Chrome sin interfaz (Playwright), 1440 × 900: el fondo de la columna del teléfono pasa de 917 px (cortado; coincide con los 915 px medidos en producción) a 877 px (dentro).
- Capturas de la franja a 390 y 1440 px, antes y después, adjuntas en la PR.
- `node scripts/check-forbidden-copy.mjs`: OK. `node scripts/forbidden-patterns.mjs`: OK.
- Reproducidas a mano las expresiones de `claims-register`, `ecosystem`, `devices`, `personhood`, `nothing-clipped` y `public-coverage` que leen `SiteLanding.tsx` y `site.module.css`: todas se cumplen.
- `tsc` sobre `SiteLanding.tsx` aislado: sin errores de sintaxis.

## No verificado

vitest real, tsc completo, eslint, `next build`, `landing-webkit` y dispositivos físicos: este entorno no puede instalar dependencias. Queda para la CI de la PR.
