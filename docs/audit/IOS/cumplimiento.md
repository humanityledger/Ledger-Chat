# Cumplimiento de las normas de Apple: evidencia

Una fila por norma de §7 de `docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`. Estado: **Cumple** (con evidencia), **Falta** (qué), **Decisión** (de quién) o **Pendiente de fase** (cuál).

Primera pasada: 15-dic-2026, sobre `main` 566b6a0, leyendo el código. Nada de esto se ha probado todavía en un iPhone.

| Norma | Estado | Evidencia o qué falta |
|---|---|---|
| 2.5.19 Nada oculto | **En curso** | Login con Google retirado (D-G, 15-dic, `test/unit/ios/store-f0.test.ts`). Lista de funciones del binario contra las notas: F6. |
| 2.3.1 Notas y metadatos exactos | Pendiente de F6 | Plantilla en §11 del prompt. Las dos descripciones de la PWA ya dicen lo mismo (B7, 14-dic). |
| 2.5.2 Sin código descargado que cambie funciones | **Decisión** T3 | Se decide con el pico de F1. |
| 2.1 Cuenta de demostración | **Falta** | No existe. La entrada con Ethereum se cierra el 31-12-2026 (`ETHEREUM_ACCESS_UNTIL`, `lib/access/ethereum-wallet.ts`). Hace falta una cuenta ya verificada por el operador y otra de reserva, sin saltarse `PERSONHOOD_REQUIRED`. |
| 4.2 Más que una web | Pendiente de F1–F5 | §5.5 del prompt. |
| 4.2.3(i) Sin instalar otra app | **Riesgo** | La verificación necesita la app de ZKPassport. Mitigación: cuenta de demostración ya verificada y notas (§11). |
| 1.2 Contenido de usuarios | **Falta** | Hay: denunciar un mensaje (090, integrada), bloquear, `/child-safety`, contacto en `legalEntity.ts`. Falta: 195 completa (en «Base lista»: motivos del tablero y plazo), 123 (cola de moderación, «Diseñado») y el plazo de respuesta publicado (decisión D6 del prompt de tiendas). |
| 5.1.1(v) Borrar la cuenta | **Cumple en la web** | `DELETE /api/user/account`, `/account/delete`, `test/unit/account/account-deletion.test.ts`; 020 integrada. Probarlo dentro de la app en F8. |
| 5.1.1(i) Política de privacidad | **Cumple en la web** | `/privacy`. Enlace dentro de la app nativa y en App Store Connect: F6. |
| 5.1.1(ix) y 3.1.5(i) Entidad legal | **Decisión** T1 | `legalEntity.ts`: persona física. Vía I mientras tanto. |
| 3.1.5(iii) Transmisiones de cripto | **Decisión** (abogado) | Antes de la vía O. |
| 3.1.5(v) Nada de moneda por tareas | **Cumple** | Los tokens de prueba se piden a voluntad y no tienen valor (`ZkWalletPanel.tsx`); `/api/auth/complete-signup` (airdrop antiguo) y `/api/referrals` retiradas en `lib/security/retiredRoutes.ts`. |
| 3.1.1 Nada digital con cripto | **Cumple** | `/api/golden-ticket/claim` retirada. No se ha encontrado nada que se desbloquee pagando. |
| 3.2.1(vii) Regalos entre personas | **Cumple** | `SendTipModal`: transferencia directa de la wallet de quien da a la de quien recibe, sin comisión nuestra; opcional. |
| 4.8 Login de terceros | **No aplica** | Sin login social desde el 15-dic (Google retirado). Entradas: passkey, ZKPassport, enlace de dispositivo y, hasta el 31-12-2026, wallet de Ethereum. |
| 5.1.2 Rastreo | **Cumple** (por confirmar en B5) | No hay SDK de analítica, publicidad ni fallos de terceros en `package.json`. |
| Manifiesto de privacidad y etiquetas | **Falta** | Inventario de datos B5 sin hacer (`docs/audit/VERIFICACION_TOTAL/datos.md` no existe). |
| Cifrado | Pendiente de F6 | Cuestionario de App Store Connect; Francia, T8. |
| Edad | **Decisión** T9 | Términos: 16 años. Declared Age Range API donde la ley lo pida. |
| Licencias | **Riesgo bajo, por confirmar en F1** | `licencias.md`. |
| Soporte y contacto | **Hecho en la web** | `/support` lleva a `/docs/contact`, con `help@ledgerchat.org` (T13). El buzón recibe correo (confirmado por el operador, 25-dic-2026). Falta: enlazarla dentro de la app (F6). |
| DSA | **Decisión** | Con gestor. |
| China (CallKit) | **Decisión** T7 | — |
| Seguridad de la cuenta de Apple | **Pendiente** (el operador) | Verificación en dos pasos, roles mínimos, clave de API solo en el CI, renovación automática. |
| Dominios asociados | **En curso** | `/.well-known/` es público en el middleware (15-dic, con test). Falta el archivo, que necesita el Team ID (F2). |
