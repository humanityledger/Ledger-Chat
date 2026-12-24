# Cambiar un secreto

Nombres sacados del código el 24-12-2026; la lista completa de variables está en `.env.example`. **Aquí nunca va un valor**, ni un trozo. La fecha del último cambio la apunta el operador en su gestor de contraseñas.

## Qué pasa al cambiar cada uno

### Sin que nadie lo note

`RESEND_API_KEY`, `VAPID_PRIVATE_KEY` (con su pública: la gente vuelve a activar los avisos), `R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_TURN_API_TOKEN`, `TURN_SECRET`, `ALCHEMY_API_KEY`, `COINGECKO_KEY`, `GIPHY_API_KEY`, `ONEINCH_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `INTERNAL_CRON_SECRET`, `CRON_SECRET`, `ADMIN_SECRET`, `NEXTAUTH_SECRET` y `ENCRYPTION_KEY` (con `JWT_SECRET` puesto, cambiarlos no cierra ninguna sesión), y las contraseñas dentro de `DATABASE_URL` y `REDIS_URL`.

Crea el nuevo **antes** de anular el viejo. Con la contraseña de Postgres, este orden: nueva contraseña → `DATABASE_URL` y `DATABASE_URL_UNPOOLED` en la app **y** en PgBouncer → desplegar → `/api/health?strict=1` en 200 → anular la vieja.

### La gente tiene que volver a entrar

Solo `JWT_SECRET`. Se cierra la sesión de todo el mundo a la vez; si se ha filtrado, es justo lo que quieres. Al volver a entrar todo sigue ahí, y el pase de verificación se rehace solo. Comprobado en local el 24-12-2026.

### No se cambian sin perder algo

| Secreto | Qué se pierde |
|---|---|
| `PERSONHOOD_ID_SECRET` | La memoria de quién se ha verificado ya: una persona podría abrir una segunda cuenta |
| `PII_ENCRYPTION_KEY` | Lo cifrado con ella, para siempre |
| `ENCLAVE_PIN_PEPPER`, `ENCLAVE_PIN_SECRET` | Todos los PIN |
| `ALPHA_INVITE_PEPPER` | Los códigos de invitación sin usar |
| `AGENT_KEY_PEPPER` | Los agentes vinculados: hay que vincularlos otra vez |
| `XMTP_BACKEND_SUB_PEPPER` | Ver el programa «XMTP propio» antes de tocarlo |
| `GIFTS_RELAYER_KEY` | Es la llave de una cuenta con saldo: muévelo antes |

Guárdalos fuera de Railway (`backup.md`).

## Los pasos

1. Genera el valor en tu ordenador: `openssl rand -base64 48`. No lo pegues en un chat.
2. Cámbialo en Railway y espera a que el despliegue diga *Active*.
3. `/api/health?strict=1` en 200, entra tú, manda un mensaje.
4. Apunta la fecha en tu gestor de contraseñas.

**Con más de una instancia**, durante un despliegue conviven el valor viejo y el nuevo un minuto: alguna sesión puede fallar una vez.

## Si se ha filtrado

Cámbialo ya, aunque sea de los que duelen; la única excepción es pensarlo dos minutos con `PERSONHOOD_ID_SECRET` y `PII_ENCRYPTION_KEY`, porque no hay vuelta atrás. Después, `oncall.md`.
