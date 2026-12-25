# Propuesta: la política de privacidad y lo que hace el código (25 de diciembre de 2026)

**Estado:** §1, §2 y §3 están escritos en `lib/docs/pages/legal.ts`, con «30 days» en §4.1 porque es lo que hace el código. El operador lo aprobó por escrito el 25 de diciembre de 2026 (OD-8). Lo demás de §4 sigue por decidir, también el aviso a los usuarios actuales.

**Por qué ahora:** Google Play compara la política de privacidad con el formulario «Seguridad de los datos» (`docs/play/README.md` §4) y con la app. Hoy la política calla cosas que el servidor guarda y dice de otras algo que ya no es verdad. La lista completa, con el archivo que demuestra cada línea, está en `docs/privacy/DATA_INVENTORY.md` y, para el público, en `/docs/data-inventory`; esas dos sí se han corregido.

## 1. Dice algo que el código no hace

| Fila de «1. Data we process» | Hoy | El código | Propuesta |
|---|---|---|---|
| Online status | «A few minutes after you go offline» | La última vez en línea se guarda **30 días**, también si la persona la oculta a los demás (`lib/chat/presencePolicy.ts`) | **Decidir** (§4.1) |
| Attachments | «Not yet encrypted» | Se cifran en el dispositivo; el servidor no tiene la clave (`lib/chat/remote-attachment.ts`) | Data: «Attachments (ciphertext)». Why: «So the recipient can download them. They are encrypted on your device and we do not have the key.» |

En «3. Service providers»: «PeerJS, Google and OpenRelay». OpenRelay ya no se usa. Propuesta: «PeerJS, Google and Cloudflare · Setting up and relaying voice and video calls. Call content is encrypted between browsers.»

## 2. No lo dice, y el servidor lo guarda

Filas nuevas para «1. Data we process», listas para copiar:

| Data | Why | Kept for |
|---|---|---|
| Username, if you choose one | So that people can find you by it. | Until you change it or delete your account. |
| Stories, and who opened them | To show them to the people you share them with, and to show you who saw them. They are not end to end encrypted. | 24 hours; the list of who opened them, 48 hours. |
| People you blocked | To refuse their contact requests and messages. | Until you unblock them or delete your account. |
| Settings | So that your devices share them. | Until you delete your account. |
| Gifts | To show who gave each gift and who has it. | While somebody has the gift. If you delete your account, your address is removed from it. |
| Notification address of each device you subscribe | So that your browser's push service can deliver notifications to it. | Until you turn them off or delete your account. |
| Support tickets | To answer you. They are not end to end encrypted. | Until you delete your account. Tickets about abuse or a child at risk stay without your address. |
| Reports you send, with the text or details you add | To review abuse and protect other people. | They stay after you delete your account, without your address. |
| Suspensions | So that a suspended person cannot come back with a new account. | They stay after the account is deleted. |

Proveedores nuevos para «3. Service providers»:

| Provider | Purpose |
|---|---|
| Your browser's push service (for example, Google or Apple) | Delivering notifications, if you turn them on. |
| GIPHY | GIF search. Our server passes your words without your account; the images load from GIPHY, which sees your IP address. |
| OpenStreetMap | Drawing the map when a location is shown in a chat. It sees that place and your IP address. |
| Anthropic | Answering you in Ledger Agent, if you use it, with your own key and straight from your browser. We receive neither the question nor the answer, unless you report one. |

## 3. «8. Deleting your account»

- Hoy: «…we delete your profile, contacts, PIN hash and the fallback messages we hold for you. Posts you made in communities are deleted or anonymised.»
- Propuesta: añadir «We keep, without your address, the reports you filed and the tickets about abuse or a child at risk. We keep the two keyed fingerprints of your document, if you verified, and any suspension.» Es lo que hace `lib/account/deletion.ts`.

## 4. Para decidir con el abogado

1. **La última vez en línea.** O la política dice «30 days», con aviso previo a los usuarios, o el código vuelve a borrar en minutos y desaparece «última vez» del chat. También cabe no guardarla para quien la oculta. Mientras se decide, la política promete guardar menos de lo que se guarda.
2. **El país de entrada no se incluye.** Existe la tabla `LoginGeoEvent`, pero ningún código escribe en ella. Si se vuelve a usar, hay que añadir su fila antes.
3. **Denuncias y suspensiones:** base jurídica (interés legítimo u obligación legal) y un plazo máximo. Hoy no tienen.
4. **Fotos y vídeos de historias denunciadas:** se borran a las 24 horas aunque haya una denuncia. Decidir si se conservan más tiempo para la autoridad, sobre todo si hay un menor en peligro.
5. **Edad:** los términos dicen 16 y la app de Google Play se publica para 18 o más. Decidir si se unifican.
6. **Registros de invitados** (`AlphaInvite`, `CusdcBetaInvite`): la política no los nombra y se conservan por cumplimiento.
7. Siguen pendientes los cambios de `PROPOSAL_2026-12-18_CHAT_SIN_DOCUMENTO.md`: la política aún dice que se comprueba a todas las cuentas.
8. Fecha de entrada en vigor y aviso a los usuarios actuales, como promete «10. Changes».

## Cómo se aplica

Con el visto bueno por escrito: editar `lib/docs/pages/legal.ts`, cambiar `REVIEWED`, traducir en `lib/i18n/docs/*.json`, y repasar el formulario de Google Play el mismo día.
