# Ficha 232: más contraste (y la pantalla de Accesibilidad, 221)

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 232, 221
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 67, sobre `main` en c29ceb7. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- No hay ningún ajuste de contraste: ni `high_contrast` ni `prefers-contrast` en `app`, `lib` o `components`.
- Los tokens de la norma viven en `app/ledger-ds.css` (`--ld-text-2` #475061, `--ld-text-3` #5b606b, `--ld-line` #e4e7ec, `--ld-divider` #eceef2, `--ld-control-line` #d0d5dd). Muchas pantallas anteriores escriben esos mismos grises como clases literales de Tailwind (`text-[#5b606b]` en 329 sitios, `border-[#e4e7ec]` en 90, `text-[#475061]` en 47, `border-[#eceef2]` en 22, `text-[#8a919c]` en 13).
- Los ajustes que cambian el aspecto se aplican en `<html>` desde `applyDOMSideEffects` de `lib/wallet/SettingsEnginePXE.ts` (así funciona `ui_density`, diseño 228), al cargar y en cada cambio.
- Reducir movimiento no tiene interruptor propio: la app sigue al dispositivo (`<MotionConfig reducedMotion="user">` en `components/Providers.tsx` y los bloques `prefers-reduced-motion` de las hojas de estilo).
- No hay pantalla de Accesibilidad. El tamaño del texto (226) está en Ajustes › Apariencia del chat. No hay transcripción de notas de voz.

## 2. Qué hace

- Ajustes › Apariencia del chat gana la fila «Accesibilidad» (221). Abre una hoja con una tarjeta:
  - **Tamaño del texto**, con el nivel actual: abre el panel que ya existe (226).
  - **Más contraste**, con «Sí» o «No»: abre la hoja 232.
  - **Reducir movimiento**: dice que sigue el ajuste del dispositivo; a la derecha, «Sí» o «No» con icono, leído del dispositivo y actualizado si cambia. Si no se puede leer, no dice nada.
  - Una nota: «Si algo no funciona con lector de pantalla o con teclado, cuéntanoslo», con el enlace a Soporte y denuncias (`/support`).
- La hoja 232 tiene el interruptor «Más contraste» («Bordes y textos secundarios más oscuros»), un ejemplo dibujado con los mismos tokens de la app (por eso enseña el resultado real) y la nota «Útil con mucha luz o baja visión. Los colores de estado no cambian, y el ajuste llega a tus otros dispositivos.».
- Con el ajuste encendido, `<html>` lleva `ld-contrast-more` y `app/ledger-ds.css`:
  - oscurece `--ld-text-2` (#323946) y `--ld-text-3` (#3d424c): 11,6:1 y 10,1:1 sobre blanco;
  - oscurece `--ld-line` (#8d94a0), `--ld-control-line` (#7c8492) y `--ld-divider` (#a9afba): bordes y pistas de interruptor ≥ 3:1;
  - hace lo mismo bajo el tema oscuro del chat;
  - solo cambia tokens: lo notan las pantallas que usan las piezas `ld-*` (las filas de Ajustes, notas, tarjetas, interruptores y unos 70 componentes). Los grises escritos como clases literales no se tocan desde aquí, porque la wallet protegida también los usa (`ZkWalletPanel`, `WalletCreation`) y `test/unit/design/protected-surfaces.test.ts` exige que `app/ledger-ds.css` solo use selectores `ld-*`.
  - No cambia la tinta, las superficies, los colores de estado (ok, aviso, peligro) ni el oro.
- Casos límite: un valor guardado que no sea `true` (texto, número, ausente) deja el contraste normal; encender dos veces no duplica nada; sin `matchMedia` la fila de movimiento no afirma nada.

## 3. Datos

- Una clave nueva sincronizada, `high_contrast` (booleano), en `lib/settings/schema.ts` con valor por defecto `false`. Viaja con el resto de los ajustes a tus otros dispositivos (`lib/settings/sanitize.ts` solo la guarda si es booleana). Sin Prisma ni migración: los ajustes se guardan como hasta ahora.

## 4. API

- Ninguna ruta nueva.

## 5. Privacidad

- Sale del dispositivo lo mismo que con cualquier otro ajuste sincronizado: el valor `true` o `false` dentro de tus ajustes. Nadie más lo ve. La pantalla 220 no cambia: no aparece ningún dato nuevo de otro tipo.

## 6. Ajustes

- `high_contrast: false` en `DEFAULT_PXE_SETTINGS`, con su entrada en `lib/settings/effects.ts` (efecto en `lib/wallet/SettingsEnginePXE.ts`).

## 7. Tests y criterio de aceptación

- `test/unit/settings/accessibility-contrast-boards-221-232.test.ts`: lógica (`contrastOn`, `applyHighContrast` idempotente y sin tocar otras clases, `deviceReducesMotion` con y sin `matchMedia`), ajuste sincronizado y saneado, efecto en el motor, contrastes calculados desde el CSS (texto ≥ 10:1, bordes ≥ 3:1, en claro y oscuro), que solo cambian esos cinco tokens y nunca las clases literales que usa la wallet, y la estructura de las dos hojas (textos con `tr()` en los cuatro idiomas, un solo interruptor, estado con icono y palabra, nada en hover).
- Aceptación: con el ajuste encendido, los textos secundarios y los bordes de Ajustes y de las pantallas hechas con las piezas `ld-*` se ven más oscuros en el acto y en tus otros dispositivos; con él apagado, la app se ve igual que antes.

## 8. Textos del tablero que cambian

- 221: «Reducir movimiento» no es un interruptor de la app (no existe ese ajuste): es una fila de estado que sigue al dispositivo.
- 221: «Subtítulos en notas de voz» se queda fuera: no hay transcripción ([FUNCIÓN PROPUESTA]).
- 221: «Más contraste» abre su hoja (232) en lugar de llevar el interruptor en la lista.
- 221: «cuéntanoslo en Ayuda» pasa a un enlace a Soporte y denuncias, que es donde se escribe.
- 232: los colores del ejemplo son los del CSS real.

## 9. Riesgos y lo que no se hace

- Las pantallas que escriben los grises como clases literales (`text-[#5b606b]` y similares, o `lg-*` en `app/glassmorphism.css`) no cambian. Pasarlas a los tokens `--ld-*` las sumaría al modo; la wallet y el ID card se quedan como están, por ser protegidos.
- No sigue a `prefers-contrast` del sistema: el tablero no lo pide; se puede añadir después.
- La primera pintura de la página usa el contraste normal hasta que el motor de ajustes arranca (igual que la densidad).
