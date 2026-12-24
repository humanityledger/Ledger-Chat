# Si el operador no está

24-12-2026. Hoy lo lleva una sola persona. Esta página es para que la app siga viva si pierde el teléfono, enferma o viaja. **Aquí no va ningún nombre, clave ni teléfono:** el repositorio es público.

## Lo que hay que preparar una vez

En papel o en un gestor de contraseñas con acceso de emergencia, **fuera de Railway, de GitHub y de este chat**:

- [ ] Por cada cuenta: con qué correo se entra, qué segundo factor usa, dónde están los códigos de recuperación y qué tarjeta la paga. Son: el dominio, Railway, GitHub, Cloudflare, fly.io, el correo, Resend, WalletConnect, Apple y Google.
- [ ] Los secretos que no se pueden rehacer (`backup.md`).
- [ ] Una segunda llave física o un segundo aparato para el segundo factor de Railway, GitHub y el dominio.
- [ ] A quién llamar: tu abogado y la persona de confianza.

**Si el correo del dominio está en ese mismo dominio y el dominio caduca, no podrás recuperar ni el correo ni el dominio.** Usa otro correo para esa cuenta.

## Qué puede hacer la persona de confianza

| Puede | No puede |
|---|---|
| Ver si la app funciona: `/status` y `/api/health?strict=1` | Leer mensajes: están cifrados en los dispositivos de la gente |
| Volver a la versión anterior (`rollback.md`) | Mover el dinero de nadie: las llaves están en cada dispositivo |
| Cerrar el chat con un aviso: `MAINTENANCE_MODE=on` | Cambiar los contratos: no tienen administrador |
| Detener pagos nuevos: `AZTEC_VALUE_MODE=exits-only` | Recuperar la llave de acceso de una persona |
| Publicar los mensajes de `oncall.md` | Hablar en nombre del operador ante una autoridad |
| Pagar la factura que falte | |

Para eso le basta entrar en Railway. **No le des** GitHub, los secretos ni las llaves de ninguna cartera.

## Si el operador no vuelve en un mes

La app sigue funcionando mientras se paguen Railway y el dominio. Lo que se pararía solo: las actualizaciones, los avisos de seguridad y el cambio a la red de XMTP propia antes de que cierre la actual. Lo honrado entonces es decirlo en público y dar a la gente tiempo para guardar sus conversaciones y mover su dinero.

## Lo que avisa solo

El dominio y el certificado: cada lunes, `.github/workflows/expiries.yml` los mira, y el aviso llega como los demás si al dominio le queda menos de un mes o al certificado menos de dos semanas. Las tarjetas y las cuotas, no: apúntalas en tu calendario.
