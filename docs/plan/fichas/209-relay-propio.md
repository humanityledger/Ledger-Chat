# Ficha 209: tu propio relay para las llamadas

```
Estado: Propuesta
Pantallas: 209
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 48 (16-dic-2026). Hasta que el operador la apruebe no hay código de esta función.

## 1. Hoy

- **No se puede elegir relay.** El relay de las llamadas es el servidor TURN que configura el operador: `/api/calls/ice` (`app/api/calls/ice/route.ts`) lee `TURN_URLS` con `TURN_SECRET` (credenciales REST de corta duración) o con usuario y contraseña fijos, y se las da a quien ha iniciado sesión.
- El ajuste `webrtc_ip_masking` (`lib/settings/schema.ts`, activo por defecto) obliga a pasar por ese relay (`iceTransportPolicy: 'relay'` en `components/terminal/LedgerChatV2.tsx`). Ajustes › Llamadas › Red lo explica (ola 42, diseño 165).
- Los avisos no pasan por el relay: van por nuestro servidor y el servicio de push del navegador (`app/api/push/send/route.ts`). El tablero dice «El relay conecta llamadas y avisos»: solo es verdad para las llamadas.
- El mapa apuntaba 209 a `NodeChoiceSheet`, que es el nodo de Aztec de la wallet privada (218, ya integrado), no el relay de las llamadas.
- Por eso 209 no es «Solo diseño»: no hay función que vestir.

## 2. Qué haría

En Ajustes › Llamadas › Red, una fila «Relay» que abre una hoja:
- **Relay de Ledger Chat** (por defecto) o **Tu relay**, como grupo de opciones (`LdRadioGroup`), igual que el nodo de Aztec (218).
- Con «Tu relay»: dirección (`turns:` o `turn:`), usuario y contraseña del TURN; «Probar y añadir» reúne candidatos con `iceTransportPolicy: 'relay'` y solo guarda si sale al menos un candidato de tipo `relay` antes de 8 s. Si no, dice por qué («No respondió», «Usuario o contraseña no válidos» cuando el navegador lo distingue) y no guarda nada.
- «Cómo montar un Ledger Relay»: un artículo de la documentación con coturn (ya es lo que describe `app/api/calls/ice/route.ts`).
- Volver al relay de Ledger Chat borra lo guardado.
- Casos límite: relay propio caído a mitad de llamada (la llamada se corta y el aviso lo dice; **no** se cae al relay de Ledger Chat sin preguntar, igual que el nodo propio de 218); `turn:` sin TLS (se acepta con un aviso: la contraseña viaja sin cifrar); dirección con espacios o sin puerto.

## 3. Datos

- Solo en el dispositivo: dirección, usuario y contraseña del TURN. **No se sincronizan** entre dispositivos (es una contraseña) ni pasan por nuestro servidor.
- Nuevo ajuste local `call_relay` (`'ledger' | 'own'`, por defecto `'ledger'`) en `lib/settings/schema.ts`, con su entrada en el registro de efectos. La contraseña no va en los ajustes sincronizados: va en el almacén local del navegador, como el nodo de 218 (`lib/aztec/wallet/node-choice.ts`).

## 4. API

Ninguna ruta nueva. Con «Tu relay», la app no llama a `/api/calls/ice`.

## 5. Privacidad

- Con tu relay, el TURN de Ledger Chat deja de ver direcciones y horas de tus llamadas; las ve tu relay.
- La otra persona sigue viendo solo la dirección del relay que uses.
- Nuestro servidor de señal sigue viendo qué cuentas se conectan (la señal no cambia).
- La pantalla 220 (lo que ve nuestro servidor) no cambia: el relay propio quita algo, no añade.

## 6. Ajustes

`call_relay` con su valor por defecto; nada más en el esquema.

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/calls/own-relay.ts`): validar la dirección (`turn:`/`turns:`, host, puerto), construir el `RTCIceServer`, y decidir «guardar» solo con un candidato `relay`.
- Que con `call_relay = 'own'` no se pide `/api/calls/ice` y se usa el servidor guardado; que con `'ledger'` todo sigue como hoy.
- Que la contraseña no aparece en los ajustes sincronizados (`lib/sync/runtime.ts`) ni en ningún `fetch`.
- Test de tablero de la hoja (textos por `t()`, estados con icono y palabra, sin cifras de latencia).
- Aceptación: una llamada entre dos cuentas con `webrtc_ip_masking` activo y un coturn propio sale por ese coturn (registro del coturn) y no por el de Ledger Chat.

## 8. Textos del tablero que cambian

- «El relay conecta llamadas y avisos» → solo llamadas.
- Las cifras de milisegundos por relay: fuera (las cifras de latencia están bloqueadas: 159 y 181).
- **Huella:** fuera. Desde una página web no se puede fijar la huella del certificado de un TURN: `RTCIceServer` no lo permite y la comprobación TLS de `turns:` la hace el navegador. Se propone retirar ese campo del tablero.
- «Elige relay» con una lista de relays públicos: no existen otros relays de Ledger Chat; solo el del operador y el tuyo.

## 9. Riesgos y lo que no se hace

- Una contraseña de TURN guardada en el navegador: se dice en la hoja y nunca sale del dispositivo.
- Un relay propio mal montado deja sin llamadas entre redes distintas; la hoja lo prueba antes de guardar.
- No se ofrece desactivar el relay desde esta hoja: eso es `webrtc_ip_masking` y sigue donde está.
