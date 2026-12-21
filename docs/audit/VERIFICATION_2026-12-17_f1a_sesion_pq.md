# Verificación F1 (parte 1) — sesiones post-cuánticas (17-dic-2026)

**Rama:** `claude/f1-pq-dm`, sobre `claude/f0-puerta-interna` (PR #591).

## Qué añade

**`lib/crypto/pq-envelope/session.ts`.** La capa de conversación sobre `envelope.ts` y X-Wing (inyectado, sin importar `lib/crypto/ml-kem`):

- `hl.pq_prekey`: la clave pública X-Wing de cada instalación. Caduca a los 7 días y se renueva el último día.
- `hl.pq_session`: un secreto nuevo de 32 bytes, envuelto con X-Wing para cada instalación de cada miembro. Rota cada 7 días y cuando aparece una instalación nueva.
- Sobres `hl.pq`: una cadena por instalación emisora, como en `envelope.ts`.

**`envelope.ts`.** `snapshot`/`restore` de las cadenas. El orden es cifrar, guardar y después enviar, para que un índice no se use nunca dos veces.

## Propiedades comprobadas (`test/unit/crypto/pq-session.test.ts`, 12 tests)

- **Arranque solo con todos los aparatos preparados.** La sesión empieza cuando todas las instalaciones de los dos miembros han publicado su prekey. Una app antigua bloquea la capa y nunca recibe un sobre que mostraría como texto crudo.
- **Lectura completa entre aparatos.** Dos personas con tres aparatos: todos leen todo, también lo enviado desde el otro aparato propio.
- **Historial tras recargar.** Se vuelve a leer, incluidos los mensajes propios, y la conversación sigue.
- **Sin suplantación de aparatos ajenos.** Un miembro no puede hablar como un aparato del otro aunque ambos tengan la clave. La instalación tiene que pertenecer al buzón que MLS autenticó según XMTP, y lo mismo vale para las prekeys.
- **Rechazos:** repeticiones, sobres alterados (sin cambiar el estado), sesiones desconocidas y envoltorios alterados.
- **Fallo al guardar.** Se lanza un error, no se envía nada y el siguiente índice es el correcto.
- **Aparato nuevo.** Queda cubierto por una sesión nueva; lo anterior le aparece como «no disponible en este dispositivo».
- **Rotación.** Prekeys y sesiones rotan a la semana.
- **Aviso de bajada.** Si el otro ya usó la capa, un mensaje sin ella se marca con aviso.
- **Formatos estrictos.** Se rechazan claves extra, claves de prototipo, tamaños incorrectos, envoltorios duplicados y epoch 0.

## Resultados

| Comprobación | Resultado |
|---|---|
| `test/unit/crypto` | 5 archivos, 257 tests en verde (incluidos los 3 KAT oficiales de X-Wing) |
| `tsc --noEmit` | Sin errores en los archivos tocados |
| `eslint` | 0 errores |
| Guard «nada fuera de los tests importa `pq-envelope` ni `ml-kem`» | Sigue en verde: esta parte no conecta nada |

## Siguiente (parte 2)

1. `runtime.ts`, que crea X-Wing con ML-KEM. Requiere la entrada `internalRelease["pq-envelope"]` con `importers`; el diff propuesto irá en el informe de la parte 2.
2. Almacén IndexedDB cifrado y borrado en `localWipe`.
3. Conexión en `lib/xmtp/client.ts` (envío) y en la lectura de mensajes, detrás de `NEXT_PUBLIC_PQ_DM`, apagado por defecto.
4. Interruptor e indicador en la conversación, en todos los idiomas.
