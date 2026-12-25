# ¿Se pueden llevar las conversaciones a la red propia? · 25 de diciembre de 2026

**Sí.** Una base de mensajes del SDK que lleva la app hoy (5.2.0) entra completa en nuestro servidor, en un navegador real. Es lento con historiales largos, y los grupos hay que volver a crearlos.

Revisión interna, hecha en un laboratorio con personas inventadas. No sustituye a una auditoría externa.

## Con qué se ha probado

| Pieza | Cuál |
|---|---|
| SDK de hoy | `@xmtp/browser-sdk` 5.2.0, el mismo paquete que lleva la app |
| SDK nuevo | `@xmtp/browser-sdk` 8.0.0, con nuestro cliente, nuestra firma y nuestras credenciales (`lib/xmtp/v8`) |
| Red de hoy | Una en miniatura dentro del ordenador (`scripts/xmtp/lab/old-network.mjs`), para no depender de la de XMTP Labs, que cierra el 1 de febrero |
| Red nueva | El servidor de XMTP de verdad con nuestro `infra/xmtp-backend/config.toml`, con la puerta cerrada: sin credencial no entra nadie |
| Navegador | Chromium 159 |

```bash
node scripts/xmtp/history-migration.mjs 2000    # .github/workflows/message-db.yml lo repite con la imagen oficial
```

## Qué sale (27 de 27)

| Pregunta | Respuesta |
|---|---|
| ¿Acepta el conversor una base del 5.2.0? La guía solo nombra el SDK 7 | Sí. Su código admite cualquier versión anterior, y la app solo ha publicado la 5.2.0 y la 5.3.0, con la misma estructura |
| ¿Funciona con la red antigua ya apagada? | Sí. No la necesita |
| ¿Llega todo? | Mismo identificador, conversación, autor, momento y texto, uno por uno |
| ¿Y los contactos bloqueados? | Siguen bloqueados |
| ¿Cambia los ficheros antiguos? | No: mismo resumen SHA-256 antes y después, y el SDK antiguo los sigue abriendo como el mismo dispositivo |
| ¿Dos veces seguidas? | No duplica |
| ¿Cerrar la app a mitad de la conversión, o a mitad de la carga? | La siguiente vez lo completa: todos los mensajes, una vez |
| ¿Con otra clave? | No entra nada |
| ¿Una cuenta que nunca escribió? | Historial vacío, sin error |
| ¿Volver a escribir a alguien? | Lo antiguo y lo nuevo, en una sola conversación |
| ¿Un grupo? | El antiguo queda para leer. Hay que crear otro |

## Lo que cambia el plan

1. **La app cerrada mientras escribe.** El conversor rechaza una base que quedó a medias, y el propio SDK no vuelve a abrirla. Tiene que ir antes la reparación de `lib/xmtp/db-rollback.ts` (`docs/sync/HOW_SYNC_WORKS.md`, apartado 11). Al SDK 8.0.0 le pasa igual: 1 de 4 bases a medias no volvió a abrir sin ella.
2. **Cargar tarda, y el chat espera.** Entre 15 y 28 ms por mensaje en un ordenador, en línea recta, y mientras tanto el cliente no contesta a nada.

   | Mensajes | Convertir | Cargar |
   |---:|---:|---:|
   | 250 | 0,7 s | 5 s |
   | 500 | 0,8 s | 10 s |
   | 1.000 | 0,8 s | 20 s |
   | 2.000 | 1,1 s | 43 s |

   Con 10.000 serían más de tres minutos, y en un móvil más. La app tiene que preguntar, enseñar que está en ello y dejar hacerlo otro día.
3. **Un mensaje sin enviar** pasa como pendiente a una conversación cerrada: no saldrá solo.
4. **Los mensajes que desaparecen** de la app van dentro del texto y también pasan. Hay que comprobar que la app los sigue ocultando.

## Lo que no se ha comprobado

- Un iPhone y un Android de verdad: ni el tiempo por mensaje ni el espacio.
- Más de 100 MB, que es el tope del navegador, y un dispositivo sin espacio.
- El historial de una persona real, con años de uso.
- El motor de Safari con el SDK 8.
