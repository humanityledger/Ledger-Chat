# App de iPhone: decisiones del operador

Cada decisión se anota con su fecha y la respuesta exacta. Hasta entonces, «Pendiente». Opciones y recomendaciones: §4 de `docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`.

| N.º | Decisión | Estado | Respuesta y fecha |
|---|---|---|---|
| T1 | Vía (I interna, O organización, M sin wallet) | **Decidida** | Cuenta *Individual* (15-dic-2026, el operador en el chat). Por tanto, **vía I**: TestFlight interno con la app entera. Externos y App Store con la wallet, solo con la S.L. (vía O). |
| T2 | Nombre en la tienda, bundle ID, SKU | **Decidida** | Bundle ID `org.ledgerchat.app`, nombre «Ledger Chat» (15-dic-2026, el operador en el chat). SKU: el mismo bundle ID. |
| T3 | Interfaz empaquetada o cargada desde `ledgerchat.org` | Se decide con el pico de F1 | — |
| T4 | Quién prueba en interno | Pendiente | — |
| T5 | Cómo se compila (Mac, Xcode Cloud, GitHub Actions) | **Decidida** | GitHub Actions para los builds y un Mac para depurar en el iPhone (15-dic-2026, el operador en el chat). |
| T6 | Dock web o barra de pestañas nativa en iOS | **Decidida** | Barra de pestañas nativa de Liquid Glass, solo en la app de iPhone; en la web sigue el dock (058 no cambia en la web) (15-dic-2026, el operador en el chat). |
| T7 | CallKit y China | Pendiente | — |
| T8 | Francia y cifrado | Pendiente | — |
| T9 | Edad mínima | Pendiente | — |
| T10 | Categoría | Pendiente | — |
| T11 | Solo iPhone o también iPad; Mac y Vision Pro | **Decidida** | Solo iPhone; Mac y Vision Pro desactivados en App Store Connect (15-dic-2026, el operador en el chat). |
| T12 | iOS mínimo (16 o 18) | **Decidida** | iOS 18 (15-dic-2026, el operador en el chat). |
| T13 | Contacto público y página de soporte | **Decidida** | Página `/support` con `help@ledgerchat.org` (15-dic-2026, el operador en el chat). Antes de publicarla en App Store Connect: comprobar que ese buzón existe y recibe correo (hoy el código solo nombra `humanityledger@icloud.com`). |
| D-G | **Nueva (15-dic):** el login con Google de `lib/auth.ts` (NextAuth, «portal de estado y suscripciones»), que ninguna pantalla usa | **Decidida: retirarlo** (15-dic-2026, el operador en el chat) | Opciones: retirarlo (una línea en `lib/security/retiredRoutes.ts` para las rutas de Google de NextAuth y quitar el proveedor), o documentarlo y dejarlo fuera de la app (si alguna vez se ofrece dentro, 4.8 obliga a dar otra opción equivalente con privacidad). Recomendación: retirarlo; nada lo usa y es una función dormida (2.5.19). |
