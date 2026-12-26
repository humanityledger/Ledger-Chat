# Una cuenta de demostración para quien revisa en Google

26 de diciembre de 2026. **Propuesta, sin construir.** La decide el operador; la parte del servidor la revisa la cuenta 2.

## El problema

Google pide que quien revisa pueda entrar siempre, desde cualquier país, las veces que haga falta y sin escribirnos ([requisitos](https://support.google.com/googleplay/android-developer/answer/15748846)). Habla de un usuario y una contraseña de una cuenta ya hecha. La nuestra no tiene contraseña: se crea con una llave que guarda el teléfono.

Hoy la ficha explica cómo crear una cuenta, con un código que evita la comprobación de la luz. Funciona en un teléfono con cuenta de Google y bloqueo de pantalla. Falla si:

- el aparato de la revisión no tiene bloqueo, o la persona no puede usar su huella;
- la prueba es automática y no sabe confirmar una llave;
- la norma obliga a dar una cuenta, y no a que se la hagan ellos.

No sabemos cuál se da. El 25 de diciembre un aparato de su laboratorio no pasó de la luz; con el código, no hay constancia de ningún intento.

## Lo que no puede ser

- **Otra puerta a las cuentas de verdad.** Ni una contraseña que sirva para algo más, ni una ruta que salte la llave de acceso.
- **Una cuenta que hable con personas.** Quien tenga el código, y un código acaba saliendo, tendría un sitio desde el que escribir a cualquiera sin haber pasado por nada.
- **Una app distinta.** Google tiene que ver la que reciben los demás. Una maqueta que hace cosas que la app no hace es engañar.

## Tres formas

| | A · Seguir como hoy | B · Demostración sin servidor | C · Cuenta de verdad, encerrada |
|---|---|---|---|
| Qué ve | La app, con su propia cuenta | Las pantallas de verdad con chats de ejemplo, y un cartel fijo: «Demo: nothing here is sent» | La app con una cuenta compartida que solo ve a tres cuentas nuestras |
| Llave de acceso | Hace falta | No | No |
| Sesión en el servidor | La suya | **Ninguna** | Una, con un permiso especial |
| Si el código se filtra | Alguien se ahorra la luz | Alguien ve una maqueta | Alguien usa una cuenta compartida; hay que comprobar cada ruta |
| Lo que puede romper | Nada nuevo | Casi nada: no toca `app/api`, salvo comprobar el código | Cada ruta del servidor tiene que saber que esa cuenta no puede. Un olvido es un fallo |
| ¿Cumple lo de Google? | Dudoso | Puede no bastar: no se manda un mensaje de verdad | Sí |
| Trabajo | Nada | Uno o dos días | Una semana, con segunda lectura |

## Lo que propongo: B, además de A

La ficha da primero el camino de hoy, que es la app entera. Debajo: «If your device has no screen lock, tap "I review this app and have a code" and then "See a demo without an account"».

Cómo sería:

1. **Apagada por defecto.** Solo existe con `REVIEW_DEMO=AAAA-MM-DD`, con fecha de fin como mucho a 120 días, y solo en la edición de Android. Pasada la fecha no hay botón ni ruta, sin que nadie tenga que acordarse.
2. **El código es el que ya hay** (`HUMAN_GATE_REVIEW`), comprobado en el servidor con los mismos límites. No hay un secreto nuevo.
3. **Lo que da el servidor no es una sesión.** Es un permiso de 30 minutos, firmado con su propia etiqueta, que solo sirve para abrir `/demo`. `requireWallet` no lo conoce, así que todas las rutas de `app/api` contestan 401 como a cualquiera que no ha entrado.
4. **Los datos son de mentira y van en la página.** Las pantallas son las de la app. Escribir pone el mensaje en la pantalla y contesta un guion. No se abre la red de mensajes ni las llamadas; la pantalla de llamada se puede ver, y dice que es de ejemplo.
5. **Sin nadie real:** el buscador solo encuentra a las personas de ejemplo.
6. **Sin dinero:** es la edición de mensajes, con sus mismos controles.
7. **Cada uso queda apuntado** en el registro, sin IP: «somebody opened the demo of the reviewers».
8. **La ficha dice la verdad:** que es una demostración, y que para ver mensajes y llamadas de verdad hace falta una cuenta.

Pruebas que tendría que pasar: sin la variable, con la fecha pasada o a más de 120 días, `/demo` es 404; con el permiso de la demostración, las rutas de `app/api` contestan lo mismo que sin nada, una a una; la página no hace ninguna petición a otro servidor; y las palabras de dinero dan cero en los cinco idiomas.

Lo que hay para empezar: las pantallas con datos de ejemplo de `components/chat/e2e`, que hoy solo se compilan para las pruebas. Habría que sacarlas a un sitio propio, sin las herramientas de prueba.

**C queda para si Google rechaza A y B.** Es la única con mensajes de verdad y la única que mete en el servidor una cuenta que no se comporta como las demás.

## Lo que decide el operador

1. ¿Se construye B, o se espera a ver qué contesta Google con el camino de hoy? Esperar no cuesta nada si la primera revisión no corre prisa; un rechazo cuesta unos días y se puede contestar.
2. Si se construye: ¿le parece bien que la ficha ofrezca una demostración sin mensajes de verdad?
3. C, solo con su sí por escrito y con la revisión de la cuenta 2.
