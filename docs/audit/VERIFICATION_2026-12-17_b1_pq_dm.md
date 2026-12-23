# Verificación B1 — capa post-cuántica conectada a los chats privados (17-dic-2026)

**Rama:** `claude/f1-pq-dm` (PR #592), sobre #591. Prompt: `docs/plan/PROMPT_TODO_LO_QUE_FALTA_2026-12-17.md`, bloque B1.

## Qué hay

| Pieza | Archivo | Qué hace |
|---|---|---|
| Sesión | `lib/crypto/pq-envelope/session.ts` | Prekeys, sesiones envueltas con X-Wing por instalación, sobres por cadena, rotación semanal, verificación de instalación contra XMTP |
| Runtime | `lib/crypto/pq-envelope/runtime.ts` | X-Wing con ML-KEM-768; único importador de ML-KEM fuera de sus tests (PLI `pq-envelope`) |
| Almacén | `lib/chat/pq-store.ts` | IndexedDB `hl-pq-v1`, filas cifradas con AES-GCM bajo una clave no extraíble del perfil y el id como dato autenticado; separado por cuenta; borrado en `wipeLocalChatData` |
| Puente | `lib/xmtp/pq-bridge.ts` | Único punto de paso entre el chat y la capa |
| Envío | `lib/xmtp/client.ts` → `sendMessage` | Solo DM y nunca señales; primero renovación de prekey y sesión, después el sobre; si la capa está activa y sellar falla, no se envía nada en claro |
| Lectura | `getMessages`, `recentDmMessagesFull`, `streamMessages` | Mensajes de control ocultos; sobres → texto (`pq: true`) o aviso traducido (`pqUnavailable`); texto plano tras usar la capa → `pqDowngrade` |
| Interfaz | `ContactInfoPanel` + `usePostQuantum` | Interruptor «Cifrado post-cuántico» con tres estados: apagado, esperando N dispositivos, activo. Textos en en, es, de, ru y zh |
| Interruptor global | `NEXT_PUBLIC_PQ_DM` (`.env.example`) | Apagado por defecto. Apagado: nada se sella ni se anuncia, y los mensajes de la capa siguen sin mostrarse como JSON |
| Documentación | `lib/docs/pages/post-quantum.ts` | Ya no dice «no protege datos hasta una revisión externa»: dice qué protege, cuándo y que no hay auditoría externa |

## Pruebas

| Suite | Resultado |
|---|---|
| `test/unit/crypto/pq-session.test.ts` | 12. Tres aparatos, recarga, suplantación entre buzones, repetición, manipulación, sesión desconocida, envoltorio alterado, fallo al guardar, app antigua que bloquea, aparato nuevo, rotación, aviso de bajada, formatos |
| `test/unit/xmtp/pq-bridge.test.ts` | 7. Dos clientes activan la capa y se escriben en los dos sentidos; eco propio antes del id; con el interruptor apagado se envía exactamente lo mismo y la lista vuelve intacta; el JSON de la capa nunca se muestra; conexión en `client.ts` (solo DM, nunca señales, todas las rutas de lectura); avisos en los 5 idiomas |
| `test/unit/chat/pq-store.test.ts` | 4. Ida y vuelta cifrada (el texto no aparece en disco), cuentas separadas, fila alterada o movida tratada como ausente, borrado |
| `test/unit/crypto/{pq-envelope,ml-kem-768}.test.ts` | KAT oficiales de X-Wing y vectores OpenSSL de ML-KEM. Los guards de importación aceptan exactamente los `importers` de la PLI `pq-envelope` |

## Lo que no está verificado aquí

- **(c)** Dos aparatos reales sobre la red de XMTP. El sandbox no llega a la red. La prueba se hará en la CI contra `xmtp-backend-staging` cuando estén las claves M2 (S1), o a mano con dos navegadores después de activar `NEXT_PUBLIC_PQ_DM` en un despliegue de prueba.
- **(c)** Marca por mensaje en la burbuja. El mensaje lleva `pq: true`, pero la burbuja todavía no lo dibuja; se hará en un PR de interfaz posterior.
- **(d)** Seguimiento automático entre aparatos propios. Activarlo en un aparato no lo activa en los demás; cada aparato lo activa por consentimiento propio, y el texto «Esperando a N dispositivos, tuyos o de la otra persona» lo explica.

## Entrada de la puerta interna

Va en un commit aparte de este PR. Fusionar el PR es la aprobación del operador.
