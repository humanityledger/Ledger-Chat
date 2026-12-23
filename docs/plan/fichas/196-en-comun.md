# Ficha 196: en común (comunidades en común)

```
Estado: Aprobada por delegación del operador (16-12-2026) en su forma estrecha, solo las comunidades en común: no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no guarda nada nuevo en el servidor, no da ningún poder sobre otras personas, no enseña nada que la persona no pudiera ver ya y no necesita una cifra del operador (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»). Los contactos en común: Propuesta, Necesita decisión del operador
Pantallas: 196
Clase PROTOCOLO: (d) propuesta nuestra, aceptada por delegación (comunidades); (d) propuesta nuestra (contactos)
```

Escrita en la ola 83 (23-dic-2026), ola 64 del plan («Contactos y seguridad»), sobre `main` ebd0e83. El tablero tiene dos mitades: contactos en común y comunidades en común. La regla del plan (§7: «solo si se puede calcular sin que el servidor aprenda la agenda de nadie») deja hacer la segunda y no la primera.

## 1. Hoy (comprobado con `git grep` en `main` ebd0e83)

- **Solicitudes de contacto** (`components/chat/ContactRequestsPanel.tsx`, diseños 182–190): una solicitud (183) enseña «Lo que sabemos»: si es persona verificada y cuándo llegó. Un primer mensaje retenido por el escudo (187) enseña solo la dirección. La cabecera del archivo ya decía que las comunidades en común no estaban.
- **Comunidades en el servidor:** `Community` y `CommunityMember` en `prisma/schema.prisma` (`walletAddress` en minúsculas, índice por `walletAddress`; el dueño puede no tener fila de miembro, y `GET /api/chat/communities` lo cuenta igual).
- **Cualquier miembro lee la lista entera de miembros** de su comunidad: `GET /api/chat/communities/[id]/members` solo pide ser miembro o dueño (`MemberSheet`). Así que saber en qué comunidades estáis los dos no enseña nada que no pudieras ver.
- **Contactos:** `ChatContact` (`owner` → `peer`) en el servidor, leído solo por su dueño (`GET /api/chat/contacts` da 403 si pides otra dirección). Nadie ve los contactos de otra persona.

## 2. Qué hace

- En una solicitud (183), dentro de «Lo que sabemos», una fila **«Comunidades en común»**: «Cargando…» mientras pregunta, «No se pudo comprobar» sin conexión o con error, **0** si no hay ninguna (sin flecha), y el número con flecha si hay alguna.
- Al tocarla, la hoja **«En común · Con <nombre>»** (el tablero): sección «Comunidades en común», una fila por comunidad con su marca de dos letras, su nombre y sus miembros, ordenadas por nombre, como mucho 20. Debajo: «Solo las comunidades en las que estáis los dos. Sus listas de miembros ya lo muestran a cada miembro.» «Atrás» vuelve a la solicitud.
- Las comunidades que Ledger Chat retiró (`moderationStatus` `REMOVED`) no salen: sus miembros solo ven el motivo.
- Casos límite: tu propia dirección o una dirección mal escrita, 400; sin sesión, 401; más de 30 preguntas por minuto desde la misma cuenta e IP, 429; la base de datos caída, 503 y la fila dice «No se pudo comprobar» (nunca «0» por un error); un nombre con caracteres de control o de dirección del texto se limpia; texto largo en alemán, 200 % y escritorio (la hoja de siempre).

## 3. Datos

Nada nuevo. El servidor contesta con `CommunityMember` y `Community`, que ya guarda. Sin migración y sin ajustes. En el dispositivo, solo el estado de la hoja mientras está abierta.

## 4. API

`GET /api/chat/communities/in-common?with=0x…` (`app/api/chat/communities/in-common/route.ts`):
- quien pregunta sale de la sesión con `requireWallet(req)`; nunca de una cabecera ni de la consulta;
- límite `checkRateLimit(<cartera>:<getClientIP(req)>, 30 por minuto)`;
- `with` validada (`peerParam`): dirección de 40 hexadecimales y distinta de la tuya;
- lee hasta 500 membresías de cada uno y las comunidades que poseéis; cruza (`sharedIds`) y devuelve `{ communities: [{ id, name, membersCount }] }` (`inCommonList`), con `Cache-Control: no-store`;
- no devuelve códigos de invitación, grupos de XMTP ni direcciones de nadie.
- **IDOR:** solo salen comunidades en las que estás tú; preguntar por otra persona no da filas de terceros. Fijado por el test.

## 5. Privacidad

- **Qué sale del dispositivo:** la dirección de quien te mandó la solicitud, hacia nuestro servidor, que ya la tiene (la solicitud está en su base de datos, `ChatContactRequest`).
- **No en un primer mensaje retenido por el escudo (187):** llegó por XMTP y nuestro servidor no sabe quién lo escribió; preguntar por esa dirección se lo diría. Ahí la fila no sale.
- **Qué ve nuestro servidor:** que preguntaste por esa dirección. No lo guarda ni lo registra; el límite de frecuencia guarda tu cartera con la IP unos minutos, como en las demás rutas. La pantalla 220 no cambia.
- **Qué ve la otra persona:** nada. No se le avisa.
- **XMTP:** nada.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- `test/unit/communities/in-common-board-196.test.ts`: `peerParam` (tuya, mal escrita, no texto), `sharedIds` (orden, sin repetir, dueño sin fila, comunidad de un solo lado, filas rotas), `inCommonList` (retiradas fuera, nombre limpio, orden, tope de 20, mínimo 1 miembro), `parseInCommon`; la ruta con sesión, limitador y Prisma simulados: solo lo compartido, nada secreto en la respuesta, una cabecera falsa no cambia quién pregunta, otra persona solo ve lo suyo, dos preguntas dan lo mismo sin escribir nada, 401, 400, 429, 503 y lista vacía; la pantalla en cada estado; textos en los cuatro idiomas; harness y captura; tablero y mapa.
- Harness `/chat?e2e=chatlist&state=in-common`, captura `harness-chatlist-in-common`.
- **Aceptación en Alpha con tres cuentas propias:** A y B en una comunidad, C en otra con B; B manda una solicitud a A: A ve «Comunidades en común · 1» y la de los dos; C no sale.

## 8. Textos del tablero que cambian

- **Contactos en común** (Hugo Gil, Lena Novak) y «Solo ves contactos en común que también tienen a Óscar como contacto, y si ellos lo permiten»: fuera del código y `[FUNCIÓN PROPUESTA]` en el tablero (`docs/design/canvas/gen/s3.py`). Ver §10.
- El título pasa de «Contactos en común» a «En común»: la hoja solo tiene comunidades.
- «1.284 miembros» sale del número de miembros de cada comunidad.

## 9. Riesgos y lo que no se hace

- Una comunidad cifrada (MLS) cuenta por sus filas de miembros en el servidor, las mismas de su lista de miembros; si una quedara desfasada, saldría o faltaría esa comunidad, igual que en esa lista.
- No se enseña en la ficha de un contacto ya aceptado ni en el perfil de otra persona: el tablero vive en Solicitudes. Llevarlo a `ContactInfoPanel` es otra ola.
- No se hacen grupos de chat en común: los grupos viven en XMTP, no en nuestro servidor, y el tablero no los pide.

## 10. Contactos en común: Necesita decisión del operador

Se podría calcular en el servidor con `ChatContact` (personas que tienes tú y que tiene la otra persona), pero:
- enseñaría a quien escribe una parte de los contactos de otra persona, y a esos contactos sin que lo sepan;
- el tablero dice «si ellos lo permiten»: haría falta un ajuste nuevo con su valor por defecto (¿apagado?), que decide el operador;
- `ChatContact` es la lista de chats de cada uno, no una agenda elegida: «contacto» no significa lo mismo para todos.

Opciones: (a) retirar esa mitad del tablero (recomendado, clase d); (b) hacerla con un ajuste «Dejar que aparezca en Contactos en común», apagado por defecto, solo entre personas que se tienen las dos como contacto; (c) un cálculo privado (intersección de conjuntos sin revelarlos), que hoy no existe en la app. Hasta que decida, no se hace.
