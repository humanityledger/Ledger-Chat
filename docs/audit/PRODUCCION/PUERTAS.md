# Puertas: ¿se publica para todos?

25 de diciembre de 2026. **Todavía no.** Un solo rojo o un solo «sin verificar» en las marcadas con ● basta para no publicar.

| # | Puerta | Dueña | Hoy | Prueba o qué falta |
|---|---|---|---|---|
| P1 ● | El chat funciona en la red propia, o hay decisión escrita con fecha antes del 1-feb-2027 | 1 | Rojo | Ninguna pantalla la usa todavía (`CUENTA_1.md`) |
| P2 ● | 1.000 mensajes con cortes: ni perdidos ni repetidos | 1 | Sin verificar | |
| P3 ● | Dos teléfonos reales, iPhone y Android | 1, el operador | Sin verificar | `docs/play/HOJA_PARA_EL_TELEFONO.md` |
| P4 ● | Miles de personas a la vez tras la misma operadora | 2 | Sin verificar | La cuenta 2 no tiene cuaderno todavía |
| P5 ● | Carga con el doble de lo esperado | 2 | Sin verificar | |
| P6 ● | Dos instancias y un despliegue sin cortes | 2 | Sin verificar | |
| P7 ● | Una copia de la base de datos restaurada de verdad | 2, el operador | Sin verificar | Nunca se ha hecho |
| P8 ● | Cero fallos de permisos altos | 2 | Sin verificar | |
| P9 ● | Recorrido completo en un Android real | 3, el operador | Sin verificar | La misma hoja |
| P10 ● | Los formularios de Google dicen lo mismo que el código | 3 | Rojo | Cinco filas: `docs/play/SEGURIDAD_DE_LOS_DATOS.md` |
| P11 | Los cinco idiomas, sin cortes ni inglés | 3 | A medias | Hecho en páginas públicas, lista de chats y ayuda. Emojis y errores del servidor, en #851 y #852. Falta que lo lean personas nativas |
| P12 | Accesibilidad AA | 3 | A medias | 10 de 14 pantallas sin fallos con axe; las 14 con #851. Faltan el teclado y el lector de pantalla |
| P13 ● | El 1 de enero ha pasado y siguen dentro | 3, 2 | Ensayado | `docs/audit/VERIFICATION_2026-12-25_UNO_DE_ENERO.md`. Se cierra el 1 de enero |
| P14 ● | Si algo cae, el operador se entera en 10 minutos | 2 | Sin verificar | |
| P15 ● | Volver a la versión anterior, ensayado | 2, el operador | Sin verificar | |
| P16 | Las tres revisiones cruzadas, sin altos abiertos | todas | Sin empezar | |

En `CUENTA_1.md` y `CUENTA_3.md` está el detalle. Quien cambie el estado de una puerta suya lo dice en su cuaderno; la cuenta 3 lo trae aquí.

## Lo que se arriesga si se publica igual

- **El 1 de febrero nadie podría enviar ni recibir** si el chat sigue en la red de XMTP Labs (P1). Es el riesgo mayor, y crece con cada persona que entre.
- Google puede rechazar o retirar la app si un formulario no coincide con lo que hace (P10).
- Un fallo de la base de datos sin una copia probada no tiene vuelta (P7).

## El primer lanzamiento

Google no deja publicar por porcentaje la primera vez; sí por países. Propuesta: uno o dos países pequeños, una semana, y después ampliar.

**Se para** (no se añaden países, y se dice en `/status`) si en una hora pasa cualquiera de estas: más del 2 % de los intentos de entrar falla, más del 0,5 % de las respuestas del servidor son errores, o hay un solo mensaje perdido o leído por quien no debía. Los dos primeros números son una propuesta; los fija el operador con lo que mida la cuenta 2.
