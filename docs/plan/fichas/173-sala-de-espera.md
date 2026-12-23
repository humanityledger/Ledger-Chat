# Ficha 173: sala de espera de una reunión

```
Estado: Propuesta. Necesita decisión del operador (quién deja entrar a quién, y si se espera a las llamadas de grupo de 163)
Pantallas: 173
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 82, sobre `main` en b69c7d9. Sin código hasta que el operador decida.

## 1. Hoy (comprobado con `git grep`)

- Una «reunión» es una llamada programada dentro de un chat de dos personas: `lib/chat/meeting.ts` (invitación con título, hora, nota y voz o vídeo) y `components/chat/MeetingCard.tsx` (cuenta atrás, «Añadir al calendario» con un .ics hecho en el dispositivo y «Unirse» desde diez minutos antes).
- «Unirse» lanza `MEETING_JOIN_EVENT` y el chat empieza una llamada normal con la otra persona del chat (`LedgerChatV2`, `onJoin`): le suena el teléfono y la llamada empieza cuando responde. Antes de responder nadie recibe tu micrófono ni tu cámara: el medio solo se conecta al responder.
- No hay organizador con poder de admitir: la invitación la manda quien la crea, pero cualquiera de las dos personas puede pulsar «Unirse».
- No hay vista previa de cámara y micrófono antes de llamar. Cómo empieza la cámara lo decide Ajustes › Llamadas (`call_camera_off`, `lib/calls/start-prefs.ts`, diseño 180).
- No hay llamadas de grupo (ficha 163, Propuesta): las rutas de salas están retiradas (`lib/security/retiredRoutes.ts`, 410).

## 2. Qué haría (dos opciones)

**A. Sala para reuniones de dos (sin servidor).** «Unirse» abre primero una pantalla con el título, la hora y quien la organizó, la vista previa de tu cámara, «Micrófono: activado/desactivado» y «Cámara: activada/desactivada» para esta llamada, y «Llamar a {nombre}». La frase del tablero pasa a la verdad del código: «{nombre} recibe la llamada al pulsar. Nadie te ve ni te oye hasta que responda.» Cambia el comportamiento de «Unirse» para todas las reuniones (hoy llama al momento), por eso se pregunta.

**B. Sala con admisión (con 163).** La del tablero: «Pedir entrar» y la organizadora deja pasar. Solo tiene sentido con llamadas de grupo y da a una persona poder sobre la entrada de otras: espera a la decisión de 163.

## 3. Datos

- A: nada nuevo; la elección de micrófono y cámara vale para esa llamada y no se guarda.
- B: el estado de la sala (quién espera, quién entra) iría por la señal del grupo o por un servidor de salas, según se decida en 163.

## 4. API

- A: ninguna ruta.
- B: si hay servidor de salas, rutas con `requireWallet(req)`, `getClientIP(req)` y límite de frecuencia; solo la organizadora admite (comprobado contra la sala, no contra una cabecera); IDOR: una admisión no sirve para otra sala.

## 5. Privacidad

- A: la vista previa es local; la cámara se abre en el dispositivo antes de llamar (se dice: «La vista previa no sale de este dispositivo»). Nada nuevo sale.
- B: la organizadora vería quién pide entrar antes de admitirlo; con servidor, también nuestro servidor (pantalla 220).

## 6. Ajustes

Ninguno nuevo. La vista previa parte de `call_camera_off`.

## 7. Tests y criterio de aceptación

- A: lógica de la elección (micrófono y cámara por llamada sin tocar el ajuste), la pantalla en el servidor, «Unirse» abre la sala y «Llamar» hace lo de hoy; la cámara se apaga al cerrar la sala sin llamar (sin luz encendida en Safari).
- Aceptación: dos cuentas; una reunión; «Unirse», cámara apagada, «Llamar»; la otra persona recibe una llamada sin vídeo.

## 8. Textos del tablero que cambian

- «Pedir entrar» y «Lucía te dejará pasar» solo con B. Con A: «Llamar a Lucía» y la frase del §2.

## 9. Riesgos y lo que no se hace

- No se reabren las rutas retiradas de salas.
- Abrir la cámara para la vista previa en un móvil gasta el único permiso de gesto de Android: la llamada debe reutilizar ese flujo (`callStartConstraints`), no pedir otro.

## Decisiones que necesita

1. ¿Opción A ahora (cambia «Unirse» para todas las reuniones) o esperar a B con las llamadas de grupo (163)?
2. Con B: ¿solo la organizadora admite, o cualquiera ya dentro?
