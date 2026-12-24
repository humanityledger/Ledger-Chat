# Secretos que lee el código

La lista, con lo que pasa al cambiar cada uno, está en `docs/runbooks/secrets.md`. Todas las variables están en `.env.example`, que sale del código y se comprueba en cada PR.

Corregido el 24-12-2026: esta página nombraba `PIN_PEPPER`, que no existe. Se llama `ENCLAVE_PIN_PEPPER`.

Ningún secreto se deriva de otro ni de `DATABASE_URL`. Si falta uno, `start.sh` inventa un valor para ese arranque y lo avisa; con `STRICT_START=1`, no arranca.
