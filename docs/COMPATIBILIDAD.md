# Dónde funciona Ledger Chat

24-12-2026. Tres cosas distintas: **lo que exige**, **lo que se prueba solo** y **lo que solo se puede probar con el aparato en la mano**.

## Lo que exige

| Para | Hace falta | Si falta |
|---|---|---|
| Abrir el chat | Web Crypto, IndexedDB, WebAssembly y BigInt | La página dice cuál (`lib/system/deviceChecks.ts`) |
| Entrar con llave de acceso | Que la llave sepa derivar un secreto (PRF) | Lo dice y propone otra llave, u otra forma de entrar |
| Entrar con una wallet | Una wallet de Ethereum | Llave de acceso |
| Avisos en iPhone | La app en la pantalla de inicio | Ajustes lo explica |

La llave de acceso es lo que más varía. Según fuentes públicas, no según pruebas nuestras:

| Sistema | Desde | Nota |
|---|---|---|
| iPhone y iPad | iOS 18; mejor 18.4 | Las primeras versiones de iOS 18 tenían fallos al usar la llave desde otro aparato |
| Mac | macOS 15 con Safari 18 o Chrome 132 | — |
| Android | Chrome con el gestor de contraseñas de Google | Es donde menos falla |
| Windows | Windows 11 24H2 o 25H2, con la actualización de febrero de 2026, y Chrome 147 o Firefox 148 | Antes, solo con llave física o con la del teléfono |
| Firefox en Android | 149 | — |

Fuentes: [Corbado, septiembre de 2026](https://www.corbado.com/blog/passkeys-prf-webauthn), [Mozilla, error 1958716](https://bugzilla.mozilla.org/show_bug.cgi?id=1958716).

## Lo que se prueba solo

| Motor | Qué | Dónde |
|---|---|---|
| Chromium | Todo el recorrido: entrar, chat, ajustes, cartera | GitHub, en cada PR |
| WebKit (el de Safari) | Portada y Ajustes, en ordenador, iPhone 15 y iPad | GitHub: `landing-webkit.yml`, `settings-webkit.yml` |
| Chromium y WebKit, con el servidor de verdad | Una cuenta en varios aparatos: añadir un teléfono, leer el QR con la cámara y vincular ordenadores, también desde el motor de Safari | GitHub: `device-keys.yml`. En WebKit no hay llaves de acceso de prueba: esa parte solo se prueba en Chromium. 25 de 25 el 25-dic-2026 |
| WebKit 2.52 en Linux | Portada, entrada, cartera, laboratorio, estado, comisiones, protocolo y documentos, en tres anchos | En local, a mano, el 24-12-2026: abren todas y nada se sale de la pantalla. El chat por dentro, no: pide llave de acceso |
| Firefox | **Nada** | No se puede instalar en este entorno |

## Las pruebas con el aparato

Diez minutos por aparato. Marca lo que falle y apunta el modelo y la versión.

| # | Haz esto | Tiene que pasar |
|---|---|---|
| 1 | Abre `ledgerchat.org` y entra con llave de acceso | Entras con uno o dos toques |
| 2 | Cierra el navegador del todo, espera un minuto y vuelve | Sigues dentro, y la conversación está donde la dejaste |
| 3 | Escribe un mensaje largo con el teclado abierto | Se ve lo que escribes; el botón de enviar no queda tapado |
| 4 | Pon el modo avión, envía dos mensajes y quítalo | Salen solos, una vez cada uno y en orden |
| 5 | Envía una foto y una nota de voz | El otro aparato las abre |
| 6 | Llama: tú con datos móviles y el otro con wifi | Conecta en menos de 10 segundos y se oye |
| 7 | Instálala en la pantalla de inicio y activa los avisos | Llega uno con la app cerrada |
| 8 | Gira el teléfono, y pon la letra al máximo | Nada se corta ni se monta |
| 9 | Deja la app una hora en segundo plano y vuelve | Se pone al día en menos de 5 segundos |
| 10 | Abre la cartera | Sale tu saldo. No envíes nada |
| 11 | Ajustes → Dispositivos vinculados: vincula un ordenador con la cámara, y añade otro teléfono con el código del ordenador | Los dos abren la misma cuenta, y el código de emparejamiento es igual en las dos pantallas |

| Aparato | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | Fecha |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| iPhone, Safari | | | | | | | | | | | | |
| iPhone, instalada | | | | | | | | | | | | |
| Android, Chrome | | | | | | | | | | | | |
| Mac, Safari | | | | | | | | | | | | |
| Windows, Chrome | | | | | | | | | | | | |
| Firefox, ordenador | | | | | | | | | | | | |
