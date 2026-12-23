# Backend XMTP de fly.io: autenticación sin descarga de claves · 23-dic-2026

- **Hallazgo:** AT-000 (alto). Cualquiera en Internet puede usar el backend mientras `[auth] enabled = false`.
- **Causa:** se apagó dos veces con commits directos a `main` (14:10 y 14:49, hora de Bucarest). #678 corrigió la audiencia, pero el backend seguía dependiendo de descargar el JWKS: tres intentos al arrancar, sin redirecciones, y se apaga si no responde durante una hora (`apps/backend/src/auth/jwks.rs`, rc5).
- **Arreglo:** la clave pública va en la configuración (`[[auth.keys]]`, secreto `XMTP_AUTH_PUBLIC_KEY`). Ni Cloudflare ni una caída de la web pueden tirar ya el backend, y si falta la clave no arranca.
- **Además:** `rate_limits.max_memory_mib = 32`, porque el valor por defecto reserva 100 MiB en máquinas de 256 MB, y `kill_timeout = 30`, como pide la guía de XMTP para fly.io.

## Evidencia

| Prueba | Resultado |
|---|---|
| Validador de XMTP (`xmtp_backend_config`, etiqueta `node-sdk-8.0.0-rc5`), con el secreto | Configuración válida |
| El mismo, sin el secreto | Rechazada: `auth.keys[0].public_key (environment variable XMTP_AUTH_PUBLIC_KEY is not available)` |
| `test/unit/xmtp` | 200 de 200. Antes fallaba 1: «config.toml asks for exactly these tokens, with authentication on» |
| Un token de la app se verifica con el PEM que imprime `scripts/xmtp/jwks-to-pem.mjs` | Sí, en `self-hosted.test.ts` |
| `check:copy`, `check:patterns` | Bien |

## No verificado
- El arranque real en fly.io y qué error dieron los registros cuando se apagó la autenticación.
- Que el `kid` publicado siga siendo `hl-1797514774874`. El script se detiene si ha cambiado.

## Necesita al operador
Poner el secreto antes de fusionar. Pasos en `docs/xmtp/FLY_IO.md`.
