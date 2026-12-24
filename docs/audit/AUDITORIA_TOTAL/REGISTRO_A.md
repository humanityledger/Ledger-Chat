# Registro · Misión A
Auditoría interna. `"audit"` sigue en `null`. Repositorio público: los fallos explotables sin desplegar van solo con su número.

## Frentes
| Frente | Estado | Hipótesis: demostradas / descartadas / no verificadas | Mutación | Recaptura n1·n2·m → quedan | Falta |
|---|---|---|---|---|---|
| A2 · Sesiones y CSRF | En curso | 4 / 1 / 6 | 20 de 20 en `checkCsrf` | Sin hacer | A2.1 y A2.2 (una sola cookie, `SameSite`): propuesta y iPhone real. A2.5, A2.7 a A2.11 |
| A3 · Autorización | En curso | 0 / 1 / 7 | Control negativo: 2 permisos rotos, los 2 detectados | Sin hacer | A3.2 a A3.8. La matriz no crea todavía regalo, agente, invitación ni pago, y no prueba un dispositivo vinculado |
| A4 · Entradas hostiles | En curso | 2 / 0 / 6 | 41 de 41 en lector y ajustes | Sin hacer | A4.3 a A4.8 fuera de los ajustes |

Los demás frentes no se han empezado.

## Hallazgos
| ID | Frente | Gravedad | Qué | Quién puede | Estado | PR | Test |
|---|---|---|---|---|---|---|---|
| AT-100 | A9 | Alto | Ajustes y perfil · en privado | En privado | Arreglado y fusionado; despliegue sin confirmar | #713 | `user-settings-write`, `profile-writers` |
| AT-101 | A4, A7 | Alto | Ajustes y perfil · en privado | En privado | Arreglado y fusionado; despliegue sin confirmar | #713 | `user-settings-write` |
| AT-102 | A2 | Medio | Ajustes · en privado | En privado | Arreglado y fusionado; despliegue sin confirmar | #713 | `user-settings-write` |
| AT-103 | A9, A16 | Medio | Perfil · en privado | En privado | Arreglado y fusionado; despliegue sin confirmar | #713 | `profile-writers` |
| AT-104 | A4 | Bajo | 21 combinaciones de ruta y método daban 500 con un cuerpo mal formado | Cualquiera | Arreglado y fusionado; despliegue sin confirmar | #713, #715 | `json-bodies`, `read-json` |
| AT-105 | A2 | Medio | Control de origen · en privado | En privado | Arreglado y fusionado; despliegue sin confirmar | #716 | `middleware-perimeter` |
| AT-106 | A8 | Bajo (funcional) | `webhooks/stripe` contesta 500 a todo con un Redis real: `bullmq` exige `maxRetriesPerRequest: null` y `lib/redis/client.ts` usa 3 | No es un ataque | Arreglado y fusionado; despliegue sin confirmar | #751 | `stripe-queue`, y prueba en local con Redis real |

## Hipótesis descartadas (qué se probó)
| Hipótesis | Experimento | Resultado |
|---|---|---|
| A2.6 · `system_handshake` y `wallet-auth` influyen en el servidor | Dirección falsa en cada cookie, 6 rutas; y cada una sola, sin sesión | La dirección falsa no aparece en ninguna respuesta; solas dan 401. Solo `user/export` difirió entre dos llamadas, sin esa dirección: causa no aislada |
| A3.1 · Una ruta con id ajeno lee o cambia algo ajeno, en los 11 tipos que crea la matriz | `scripts/audit/matriz-autorizacion.mjs`: 699 llamadas por persona como nadie, Bruno y Eva (suspendida) | Ningún texto privado de Ana leído, ninguna fila suya cambiada |

## Campañas
| N.º | Dónde se rompe | Primer control | Segundo control | Test |
|---|---|---|---|---|

## Para la otra cuenta
- [ ] `lib/store/useSettingsStore.ts` · los métodos `setEmail`, `setChatName` y `setChatBio` ya no guardan nada en el servidor; nadie los llama · retirarlos · no bloquea
- [ ] `lib/crypto/CommunityInviteEngine.ts` · `verifyCryptographicInvite` supone que `token` es texto; la ruta ya lo comprueba · hacerlo también dentro, o retirarlo si nada emite `inv_…` (A11.4) · no bloquea
