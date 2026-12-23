# Ficha 146: silenciar una comunidad

```
Estado: Propuesta
Pantallas: 146
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 81 (23-dic-2026), ola 60 del plan («Comunidades I»; la ola 77 la dejó para la siguiente ola de fichas), sobre `main` fb0e677. **Necesita decisión** del operador (§9): hoy las comunidades no avisan de nada, así que no hay nada que silenciar. Antes hay que decidir si las comunidades avisan y por qué camino, y eso es un cambio de lo que ven nuestro servidor y el servicio de push. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` fb0e677)

- **Las comunidades no avisan.** Los mensajes de los canales cifrados se quedan en `CommunityReader` (`lib/xmtp/group-routing.ts`: «Keeps community MLS channels in CommunityReader»); el aviso con la pestaña oculta y el push (`push.notifyIfHidden`, `pushRelayText` en `LedgerChatV2`) solo salen para chats privados. Las comunidades abiertas (`openPosts`) tampoco mandan push (`lib/push`, `app/api/push/send` no las mencionan).
- **No hay contador de no leídos en la lista de comunidades** (`components/chat/LedgerCommunitiesTab.tsx`) ni en el dock. Dentro del lector sí: la primera publicación sin leer y las menciones sin leer (`lib/communities/reading.ts`, `unreadMentionIds` en `lib/communities/daily.ts`), que solo se ven al abrir la comunidad.
- **No hay canal de anuncios:** `CommunityChannel` no tiene tipo; «announcements» es solo un ejemplo de nombre en Gestionar.
- Silenciar un chat existe (diseños 116 y 053): `muted:<chat>` y `muteuntil:<chat>` en el almacén del dispositivo (`lib/sync/deviceState.ts`), con 8 horas, 1 semana y Siempre (`lib/chat/mute.ts`), sincronizado entre tus dispositivos.

## 2. Qué haría (si se decide que las comunidades avisen)

- **Antes (otra ficha, la decisión 1):** que las comunidades avisen. Dos caminos: (a) solo dentro de la app, un número de no leídos por comunidad en la lista y en el orbe, calculado en el dispositivo con `reading.ts`; o (b) además, push cuando la pestaña está oculta, que en las comunidades cifradas tendría que mandar la app de quien publica a cada miembro a través de nuestro servidor.
- **Después, esta pantalla:** en el menú de la comunidad y en su cabecera, «Silenciar»: hoja con 8 horas, 1 semana y Siempre (las mismas de `MUTE_CHOICES`), y dos interruptores, «Avisar si me mencionan» (encendido) y «Avisar de los anuncios» (solo si hay canal de anuncios, decisión 3). Una comunidad silenciada no suma no leídos ni avisa, salvo lo que dejen los interruptores, y su fila dice «Silenciada» en palabra.
- Estados: silenciar sin conexión (se guarda en el dispositivo y se sincroniza después), el plazo que vence (se quita solo, como en los chats), texto largo y escritorio.

## 3. Datos

En el dispositivo y sincronizado como los chats: `muted:community:<id>`, `muteuntil:community:<id>`, y dos claves para los interruptores (`mutementions:community:<id>`, `muteannounce:community:<id>`), sin cambios en Prisma. Si los interruptores fueran ajustes generales, irían con su valor por defecto en `lib/settings/schema.ts` y en el registro de efectos.

## 4. API

Ninguna para silenciar. El camino (b) de la decisión 1 sí necesitaría una ruta de push para comunidades, con `requireWallet(req)`, `getClientIP(req)`, límite de frecuencia y la comprobación de que quien publica es miembro de esa comunidad y los destinatarios también.

## 5. Privacidad

- Silenciar no sale del dispositivo salvo por la sincronización cifrada entre tus dispositivos (`lib/sync/runtime.ts`), como el silencio de un chat.
- El camino (a) no enseña nada nuevo a nadie. El camino (b) enseñaría a nuestro servidor y al servicio de push cuándo publica alguien en una comunidad y a quién se avisa; la pantalla 220 lo tendría que decir.

## 6. Ajustes

Ninguno con el camino (a) y claves por comunidad. Ver §3 si se prefieren ajustes generales.

## 7. Tests y criterio de aceptación

- Lógica pura: silenciar 8 h y 1 semana termina a su hora, Siempre no; una comunidad silenciada no suma no leídos; una mención sí, si «Avisar si me mencionan» está encendido.
- Pantalla: `LdSheet` con `LdRadioGroup` y `LdToggleRow`, textos con `t()`, sin acciones solo en hover.
- Aceptación en Alpha con dos cuentas propias: B silencia la comunidad de A 8 horas; A publica y B no ve el número; A menciona a B y B sí lo ve.

## 8. Textos del tablero que cambian

- «Avisar de los anuncios» solo con canal de anuncios (decisión 3); sin él, fuera.
- «Builders Madrid» es un ejemplo.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** ¿las comunidades avisan? ¿Solo dentro de la app (a) o también con push (b)? Recomendación nuestra: (a), que no enseña nada nuevo al servidor; esta pantalla se construye encima.
- **Decisión 2 (el operador):** ¿las menciones avisan aunque la comunidad esté silenciada, como dice el tablero? Recomendación nuestra: sí, encendido por defecto.
- **Decisión 3 (el operador):** ¿existe un canal de anuncios (solo la administración escribe) con su marca en `CommunityChannel`? Recomendación nuestra: no por ahora; el interruptor no sale.
- No se hace: silenciar sin que haya avisos, silenciar canales sueltos ni silenciar en el servidor.
