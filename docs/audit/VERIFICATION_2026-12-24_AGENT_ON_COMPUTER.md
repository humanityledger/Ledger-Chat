# Ledger Agent en el ordenador, sin npm: comprobaciones del 24-12-2026

Diseño: `docs/design/AGENT_BRIDGE.md` §6. Paquete: `packages/ledgerchat-agent` 3.3.0.

## Qué cambia

- **El fallo de partida:** la app mostraba `ledgerchat-agent link`, un comando de un paquete que nunca se publicó en npm (404). Nadie podía usar el agente del ordenador.
- **Ahora** se instala con una línea desde ledgerchat.org, sin npm ni Node.js, y se abre con un icono. Todo está en Ajustes → Ledger Agent y en `/agent/computer`; el menú del agente del móvil enlaza ahí.
- **`start`**, lo que abre el icono: vincula con el QR, pide una carpeta, comprueba Claude Code y escucha. Las siguientes veces no pregunta nada.

## Demostrado aquí (Linux x64)

| Qué | Resultado |
|---|---|
| `npm test` en el paquete | 142 tests: 141 pasan, 1 omitido (pide el Claude Code real) |
| `install.sh` entero con `dash`, en una carpeta con espacios | Instala, carga la biblioteca de XMTP y crea el icono. Repetirlo no descarga nada. Node.js salió de una copia local: nodejs.org no está permitido en este entorno |
| Una suma cambiada | Lo dice, no usa la descarga y no deja restos |
| Los cuatro archivos y la página con `next dev` | 200 sin sesión; los instaladores, como texto UTF-8 |
| Pantallas en 360, 390, 700, 760 y 1000 px, en español, alemán y ruso | Nada se sale; botones de 44 px o más. Dibujadas sueltas, no dentro de la app |
| `check:copy`, `check:patterns`, `check:brand`, eslint | Sin errores |
| `npx vitest run` | 6.665 pasan. 10 archivos no corren aquí: falta el cliente de Prisma, que este entorno no puede generar |

## Lo que comprueba GitHub en cada cambio del paquete

`.github/workflows/ledgerchat-agent.yml` ejecuta el instalador entero, dos veces, en Windows (PowerShell 5.1), macOS y Linux, con el Node.js real, y compara sus sumas con las que publica nodejs.org.

## No verificado

- Un ordenador real con una cuenta real: QR, aprobación en el móvil, carpeta, Claude Code y una tarea de ida y vuelta.
- El icono abierto con doble clic, y lo que digan SmartScreen, Gatekeeper o un antivirus. Los archivos no llevan firma de Windows ni de Apple.
- La instalación de Claude Code desde `start`, y su inicio de sesión.
- Alemán, ruso y chino: traducción automática. En el terminal solo hay español, inglés y rumano.

## Límites conocidos

- **Mac con Intel:** el SDK 8 de XMTP no trae biblioteca para ellos. Funcionan en la red de XMTP Labs y dejarán de hacerlo al pasar a la propia.
- **Al pasar a la red propia** hay que publicar antes una versión del agente que la use por defecto: hoy usa la de Labs. `start` avisa de que hay versión nueva; no se actualiza solo.
- El guion llega de nuestro servidor: quien controle el servidor controla el guion, como el resto de la app.

## Prueba del operador (unos diez minutos)

1. Con el despliegue hecho, en un portátil con Windows, abrir `ledgerchat.org/agent/computer`. Si dice que los agentes no están disponibles, falta `AGENT_KEY_PEPPER` en Railway.
2. Copiar la línea, pegarla en PowerShell y esperar.
3. Escanear el QR con el móvil, aprobar y confirmar la cuenta en el ordenador.
4. Pulsar Enter en la carpeta y en el permiso.
5. Escribir desde el chat «¿Qué hay en la carpeta?». Debe responder.
6. Cerrar la ventana, abrir el icono del escritorio y escribir otra vez.
