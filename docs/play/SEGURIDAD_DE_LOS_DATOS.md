# «Seguridad de los datos»: formulario, política y código

25 de diciembre de 2026, sobre `9f1876d`. Lo pide la puerta P10: que el formulario de Google, la política de privacidad (`lib/docs/pages/legal.ts`) y el código digan lo mismo.

**Cómo se hizo.** Leyendo el código, y usando la app en el laboratorio: crear la cuenta, nombre de usuario, ajustes, solicitud de contacto, historia y consulta a soporte. Después se miró cada tabla de la base de datos y cada servidor al que habló el teléfono.

## Lo que no coincide

| Id | Formulario (`README.md` §4) | Política | Código | Qué hacer |
|---|---|---|---|---|
| C3-006 | No nombra la IP | La IP solo en los contadores de límites, minutos, y en los registros del alojamiento | Arreglado el 25-12-2026 por la cuenta 2: `app/api/user/settings/route.ts` ya no guarda la IP en `AuditLog` | Nada |
| C3-007 | «No se comparte con terceros» | PeerJS, para «montar y retransmitir llamadas» | Sin `NEXT_PUBLIC_PEERJS_HOST`, cada vez que se abre el chat, haya o no llamada, el teléfono se conecta a `0.peerjs.com`, un servicio público ajeno, con los 10 primeros caracteres de la dirección (`lib/calls/media.ts:317`) | Poner nuestro servidor antes de publicar. Si no, el formulario tiene que decir que se comparte un identificador |
| C3-008 | «Ubicación: no» | No lo dice | El servidor lee el país que Cloudflare deduce de la IP para abrir o cerrar la app (`lib/security/geoPolicy.ts:122`). No lo guarda | Google pide declarar la ubicación aproximada aunque salga de la IP, y también lo efímero. Propuesta: «Ubicación aproximada · Sí, efímera · Obligatoria · Cumplimiento y seguridad» |
| C3-009 | «Otros datos personales»: solo efímero | Dos huellas del documento y de la persona, que se conservan tras borrar la cuenta | Igual que la política (`lib/personhood/keys.ts`) | Cambiar la fila: «Sí, no efímero, opcional · Prevención del fraude y cuenta». La fecha de nacimiento y la nacionalidad sí son efímeras; las huellas no |
| C3-010 | No lo dice | «No usamos analítica» | Cada carga del chat suma uno al contador del día, con la zona horaria del teléfono (`lib/stats/useVisitBeacon.ts`). Sin cuenta, sin IP y sin identificador | No es un perfil, pero es una medida de uso. Decirlo en el inventario y en la política, y añadir «Análisis» a «Interacciones con la app» |

## Qué marcar en la consola, fila a fila

En Play Console: **Contenido de la aplicación › Seguridad de los datos › Gestionar › Tipos de datos**. Lo demás del formulario, como está en `README.md` §4. Son cuatro filas, y al final se guarda y se envía.

| Id | Fila de la consola | Qué se marca | Con qué texto se comprueba después |
|---|---|---|---|
| C3-007 | Datos personales › **IDs de usuario** | Recogidos: **sí**. Compartidos: **sí**, mientras `NEXT_PUBLIC_PEERJS_HOST` no esté en Railway. Efímeros: no. Obligatorios: sí. Para qué se recogen: funciones de la aplicación, gestión de la cuenta, prevención del fraude y seguridad. Para qué se comparten: funciones de la aplicación | La ficha dirá «Se pueden compartir: IDs de usuario». El día que las llamadas pasen por nuestro servidor, se quita |
| C3-008 | Ubicación › **Ubicación aproximada** | Recogida: **sí**. Compartida: no. Efímera: **sí**. Obligatoria: sí. Para qué: prevención del fraude, seguridad y cumplimiento. La ubicación exacta, no | La ficha puede no enseñarla, por ser efímera |
| C3-009 | Datos personales › **Otra información** | Recogida: sí. Compartida: no. Efímera: **no**. Obligatoria: no, la persona elige verificarse. Para qué: gestión de la cuenta, prevención del fraude y seguridad | La política dice lo mismo: las dos huellas se conservan después de borrar la cuenta |
| C3-010 | Actividad en la aplicación › **Interacciones con la aplicación** | A lo que ya hay, añadir **Estadísticas** | |

La fila C3-008: Google cuenta como ubicación aproximada la que se deduce de la IP. Una copia antigua de su ayuda decía que, si es efímera, no hace falta ponerla; la de hoy no lo dice. Marcarla como efímera es verdad en los dos casos.

## Lo que sí coincide

| Dato | Formulario | Política | Código |
|---|---|---|---|
| Nombre visible y foto | Opcional | Sí | `app/api/user/profile/route.ts:39` |
| Nombre verificado | Opcional | Sí | `PersonhoodBinding.displayName` |
| Dirección de la cuenta, nombre de usuario | Obligatorio | Sí | `app/api/chat/username/route.ts:75` |
| Contactos y solicitudes | Sí | Sí | `app/api/chat/contacts/request/[action]/route.ts:69` |
| Mensajes que lee el servidor: comunidades públicas y camino de reserva | Sí | Sí | `app/api/chat/communities/[id]/posts/route.ts:173`, `lib/chat/onionQueue.ts:39` |
| Historias, foto y vídeo | Sí | 24 horas | `app/api/chat/stories/route.ts:240` |
| Búsqueda de GIF | Efímero | Sí | `app/api/gifs/route.ts:18` |
| Fallos y diagnóstico | Sí | Sí | `app/api/chat/delivery-report/route.ts:39` |
| Dirección de avisos de cada aparato | Opcional | Sí | `lib/push/devices.ts:32` |
| Aparatos vinculados | Sí | Sí | `app/api/auth/device-key/record/route.ts:48` |
| Mensajes, fotos y archivos cifrados de extremo a extremo | No se declara | Sí | Google no pide declararlos |

## Con qué servidores habla la edición de Android

En `/chat`, `/communities`, `/settings`, `/support`, `/docs/privacy`, `/account/delete`, `/child-safety`, `/agent` y `/connect`: el nuestro, `api.production.xmtp.network` y `0.peerjs.com` (C3-007). Nada más al abrir. GIPHY, OpenStreetMap, Anthropic, el servicio de avisos y los servidores de llamadas entran solo al usar lo suyo; eso está leído en el código, no medido.

## Borrar la cuenta

Hecho en el laboratorio desde `/account/delete`: la dirección estaba en 8 columnas de 7 tablas y después en ninguna; la sesión deja de valer; de `AuditLog` se borran la cuenta y la IP. En Redis quedan contadores de límites, que caducan solos en 48 horas como mucho, y la marca de que la sesión terminó, 30 días. No probado: una cuenta verificada, y una dueña de una comunidad.

## Cookies de verdad

Las que pone el servidor al entrar, y que la política de cookies **no** nombra. Es una propuesta para el abogado (OD-8), no un cambio.

| Cookie | Para qué | Dura | La leen los guiones |
|---|---|---|---|
| `hl_human_gate` | Recuerda que se pasó la comprobación de presencia | 5 minutos | No |
| `system_handshake`, `wallet-auth` | La dirección de la cuenta, para partes antiguas de la app | 7 días | **Sí** |
| `wagmi.store`, `wagmi.recentConnectorId` | La última wallet conectada. También aparecen en cuentas sin wallet | Hasta cerrar el navegador | Sí |

`system_handshake` y `wallet-auth` están por retirar desde hace tiempo (`CLAUDE.md` §3). Mejor quitarlas que describirlas: pedido a la cuenta 2.

## Fuentes de Google

Leídas el 25-12-2026: [formulario de seguridad de los datos](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en). Se comparte lo que llega a un tercero que no trabaja por encargo nuestro; lo efímero también se rellena en el formulario; de una IP se declara el uso que se le da.
