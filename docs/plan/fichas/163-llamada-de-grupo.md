# Ficha 163: llamada de grupo

```
Estado: Propuesta
Pantallas: 163, 172 (y la barra de llamada de grupo del tablero 168)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 42 (16-dic-2026). Hasta que el operador la apruebe no hay código de esta función.

## 1. Hoy

- **No hay llamadas de grupo.** Las llamadas son de dos personas: PeerJS + WebRTC en `components/terminal/LedgerChatV2.tsx`, con la señal (llamar, responder, colgar) como mensajes XMTP cifrados y el medio cifrado en tránsito con DTLS-SRTP.
- Una invitación antigua a una llamada de grupo (`__CALL_GROUP_CREATED__:`) se muestra como `GroupCallBubble` en `components/chat/MessageBubble.tsx`, que dice «Group calls are not available yet» y no ofrece botón: «nothing in Ledger Chat creates or joins a room».
- Las rutas de salas (`app/api/call/room`, `room/[roomId]/join`, `room/[roomId]/moderate`, `/api/call/token`) existen en el árbol, pero están retiradas: `lib/security/retiredRoutes.ts` las lista y responden 410. El registro de cambios lo dice (`lib/docs/pages/changelog.ts`: «Server routes for group calls … now answer 410»).
- El relay de las llamadas es el TURN que devuelve `/api/calls/ice` (credenciales de corta duración) y el ajuste `webrtc_ip_masking` (por defecto, activo) obliga a pasar por él (`iceTransportPolicy: 'relay'`).
- Por eso 163 y 172 no son «Solo diseño»: no hay función que vestir. El tablero 168 (llamada minimizada) dibuja también una llamada de grupo («Estudio Arce · 4 miembros»); la llamada minimizada de dos personas ya existe y es más rica que el tablero (isla y ventana flotante, `components/activities`).

## 2. Qué haría

Una llamada de voz o de vídeo dentro de un grupo o un canal de comunidad, para pocas personas:
- empezar desde la cabecera del grupo; las demás personas ven «Llamada en curso · Unirme» en el chat, nunca un timbre obligatorio para todos;
- mosaico de 2 × 2 como el tablero (quién habla, con contorno y palabra «Habla Pablo», nunca un punto que palpite); micrófono apagado con icono y palabra;
- salir no cuelga a los demás; la llamada termina cuando se va la última persona;
- casos límite: alguien sin permiso de cámara (entra solo con audio); alguien que entra dos veces desde dos dispositivos; el grupo cambia de miembros durante la llamada (quien sale del grupo sale de la llamada); red caída (vuelve a entrar sin que los demás hagan nada).

## 3. Datos

- **Sin sala en el servidor, si se puede:** malla WebRTC (cada persona con cada una), con la señal como mensajes XMTP del propio grupo. Funciona hasta unas 4 personas; más allá el ancho de subida de un teléfono no alcanza.
- **Con más personas** haría falta un servidor de medios (SFU). Eso cambia la privacidad (ver §5) y el coste, y es una decisión del operador.
- Nada nuevo en Prisma en la opción de malla. Si se eligiera una sala en el servidor, el modelo sería aditivo, con caducidad, y sustituiría a las rutas retiradas en lugar de reabrirlas.

## 4. API

- Opción malla: ninguna ruta nueva; se reutiliza `/api/calls/ice` (solo con sesión, por el middleware; sus credenciales TURN son de corta duración).
- Opción SFU: rutas nuevas con `requireWallet(req)`, `getClientIP(req)` y límite de frecuencia; solo los miembros del grupo (comprobado contra la pertenencia del grupo, no contra una cabecera) pueden pedir un token; IDOR: un token de sala no sirve para otra sala.

## 5. Privacidad

- Malla: el medio va cifrado de punto a punto (DTLS-SRTP) entre cada par, por el relay si `webrtc_ip_masking` está activo; nuestro servidor solo entrega credenciales TURN. Cada participante sabe quién está en la llamada.
- SFU: el servidor de medios ve los paquetes cifrados por salto (DTLS-SRTP termina en el SFU) salvo que se añada cifrado de extremo a extremo por encima (insertable streams / SFrame). La pantalla 220 («qué ve nuestro servidor») tendría que decirlo.

## 6. Ajustes

Ninguno nuevo en la opción de malla. Si hiciera falta un tope de personas, va con su valor por defecto en `lib/settings/schema.ts` solo si es de la persona; si es del servicio, es una constante del servidor que decide el operador.

## 7. Tests y criterio de aceptación

- Lógica pura de la malla (quién llama a quién al entrar, sin duplicar pares; quien sale del grupo sale de la llamada; segunda entrada del mismo dispositivo sustituye a la primera).
- Fuente: ningún timbre para los demás miembros; estados con icono y palabra; nada que palpite.
- Aceptación: tres cuentas en tres dispositivos se oyen durante 5 minutos por el relay, con captura y el registro de ICE de cada una.

## 8. Textos del tablero que cambian

- «4 personas · 32:10» solo si el número sale de la llamada, no del grupo.
- «Añadir personas» dentro de la llamada: fuera hasta que exista invitar a una llamada.

## 9. Riesgos y lo que no se hace

- No se reabren las rutas retiradas de salas: tenían su propio modelo de contraseña y moderación, y nadie las usa.
- No se promete un número de personas sin probarlo en teléfonos reales.
- **Necesita decisión del operador:** malla para pocas personas o servidor de medios, y el tope de personas.
