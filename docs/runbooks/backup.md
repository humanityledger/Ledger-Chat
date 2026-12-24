# Copias de seguridad y restauración

Comprobado el 24-12-2026 en local. Lo que depende de Railway lo confirma el operador.

## Qué se perdería

| Qué | Dónde está | ¿Copia? | Si se pierde |
|---|---|---|---|
| Cuentas, contactos, comunidades, avisos | Postgres de Railway | Diarias, semanales y mensuales desde el 1-12-2026 (`docs/SCALABILITY_PLAN.md`). Que sigan activas, y cuánto duran, sin confirmar | Nadie encuentra a nadie |
| **Secretos** (variables de Railway) | Railway | **Ninguna que se conozca** | Ver abajo: una copia de la base de datos sin ellos vale mucho menos |
| Fotos y archivos cifrados | Almacén R2 | Sin confirmar | Los archivos viejos no se abren |
| Mensajes | Red de XMTP y los dispositivos de la gente | No dependen de nosotros hoy | — |
| Servidor propio de XMTP | Su base de datos | Programa «XMTP propio» | Hoy, solo pruebas |
| Límites, contadores, tareas | Redis | No hace falta | Se rehacen solos |
| Código, contratos, direcciones | GitHub | Cada copia de trabajo | — |

### Los secretos que no se pueden rehacer

Guárdalos **fuera de Railway**, en un gestor de contraseñas. Con la base de datos restaurada pero sin ellos:

| Secreto | Qué deja de funcionar |
|---|---|
| `PERSONHOOD_ID_SECRET` | «Una persona, una cuenta»: las huellas guardadas no coinciden y todo el mundo tendría que verificarse otra vez |
| `PII_ENCRYPTION_KEY` | Los datos cifrados con ella no se pueden leer nunca |
| `ENCLAVE_PIN_PEPPER` | Todos los PIN dejan de valer |
| `ALPHA_INVITE_PEPPER` | Los códigos de invitación repartidos dejan de valer |
| `JWT_SECRET` | Se cierra la sesión de todo el mundo. Molesta, no se pierde nada |

## Ensayo en tu ordenador, con datos inventados

```bash
DRILL_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/drill bash scripts/ops/restore-drill.sh
```

Copia, toma la huella de cada tabla, **borra la base de datos**, restaura y compara. También comprueba que media copia no pasa por buena. Se niega a trabajar contra otra máquina. Apunta su última línea en `docs/ops/restore-log.md`.

## Una copia real, en 10 pasos

Una vez al mes. Lo hace el operador: son datos de personas y no salen de Railway.

1. En Railway, abre el servicio **Postgres** y su pestaña de copias. Apunta la fecha de la más reciente. Si no hay ninguna, para aquí: eso es lo primero que hay que arreglar.
2. Crea un **entorno nuevo** llamado `restauracion`. Nunca restaures sobre producción.
3. Restaura la copia en el Postgres de ese entorno. Apunta la hora de inicio y la de fin.
4. Abre la consola de esa base de datos y ejecuta las consultas de `scripts/ops/restore-check.sql`. Solo leen, y solo dan recuentos y fechas.
5. La migración más reciente tiene que ser la de producción en la fecha de la copia.
6. El registro más nuevo de `User` dice **cuánto se habría perdido**: la diferencia con la hora de la copia.
7. Compara los recuentos con los de producción (el mismo archivo, allí).
8. Apunta la línea en `docs/ops/restore-log.md`.
9. **Borra el entorno `restauracion` entero.** Son datos de personas.
10. Si algo no cuadra, avisa antes de necesitarla.

## Objetivos propuestos

Volver a funcionar en **60 minutos** y perder como mucho **1 hora** de datos. Con una copia al día se pueden perder 24 horas: para bajar de ahí hace falta copia continua. Mira qué ofrece tu plan de Railway y decide.

## Antes de una migración que quite algo

Copia a mano desde Railway, y no fusiones hasta verla terminada.
