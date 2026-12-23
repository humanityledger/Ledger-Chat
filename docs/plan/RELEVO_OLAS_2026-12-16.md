# Relevo de las olas de integración (16-12-2026)

Para la siguiente sesión que siga integrando diseños. Lo manda `docs/plan/PROMPT_INTEGRACION_TOTAL.md`; esto añade lo aprendido el 16-12.

## Una sola sesión produce olas

El operador lo pidió el 16-12 (10:28): una sola sesión hace olas. Dos sesiones a la vez abrieron la misma ola dos veces (#567 y una copia descartada). Antes de empezar: `gh api 'repos/humanityledger/Ledger-Chat/pulls?state=open'` y `git ls-remote origin 'refs/heads/claude/wave-*'`. Si hay una rama de ola abierta que no es tuya, para y pregunta.

## Estado al cerrar (tras #570)

- 151 filas en «Integrado» según `scripts/design/map-status.py` (con #570 fusionado).
- Decisiones del bloque D tomadas por delegación: `docs/plan/DECISIONES_2026-12-16.md`. 021 espera la firma del abogado.
- Siguiente ola: llamadas (166, 168, 177, 180, 181). 168 ya se revisó en la ola 42 y está pendiente de decidir si la isla dice «Llamada con …» en palabras.
- Después: 170 171 (llamadas en escritorio), 188 200 202 212 (contactos y cuenta), 209 213 219 220 (seguridad y servidor), 210 230 233 (ajustes en escritorio), y 004 007 008 049 054 138 207.
- Luego el bloque B (14 «Falta una parte») y el C (51 «Función nueva», ficha primero; con la delegación del 16-12 la ficha puede aprobarse salvo dinero, claves o texto legal).

## Verificar de verdad (lo que las sesiones anteriores no hacían)

Una ola no se da por buena sin compilar y mirar. En la sandbox Linux funciona así:

1. `npm ci --legacy-peer-deps` (unos 2 min).
2. Prisma no descarga motores aquí: sustituye `node_modules/.prisma/client/default.js` e `index.js` por un stub local (no se sube) que exporta un `PrismaClient` cuyo acceso devuelve un Proxy profundo; con eso `next build` recoge los datos de página.
3. Google Fonts está bloqueado: `NEXT_FONT_GOOGLE_MOCKED_RESPONSES=<archivo .js>` que devuelve, para cada URL de `app/layout.tsx` (Inter, Instrument Serif, IBM Plex Mono), un `@font-face` con `src: url(/ruta/a/un.ttf)` local.
4. `NEXT_PUBLIC_E2E_HARNESS=1 NODE_OPTIONS=--max-old-space-size=5120 npx next build --no-lint` (unos 8 min; 2 núcleos, 8 GB: mata antes cualquier `next-server` o Chrome que quede vivo, o el build muere por memoria).
5. `npx next start -p 3100` y capturas con Playwright 1.49 usando `/usr/bin/google-chrome` (no hay WebKit en la sandbox). Para ver el final de una pantalla que se desplaza por dentro, rueda con `page.mouse.wheel` sobre el contenido.

## Trampas encontradas

- El mapa tiene una tabla de correcciones con filas que empiezan igual (`| 122 |`). Al cambiar una fila de pantalla, filtra por número de columnas (6 en el mapa, 4 en PENDIENTE).
- `test/unit/ledger-ds/ledger-ds.test.ts` fija los estados permitidos del mapa; ya acepta los dos «Retirado».
- Si una ola necesita el harness de una ola sin fusionar, apílala sobre esa rama y dilo en el PR («merge #N first»).
- Las olas que añaden vistas de harness no deben fijar la lista exacta de vistas en su test: usa `arrayContaining`.
- `test/unit/chat/scheduled.test.ts` falla en una máquina en UTC+2 (NOW + 1 h cruza medianoche); en CI (UTC) pasa.
- Frases que se colaron y eran falsas: «espera en sus Solicitudes hasta que acepte» (solo con el escudo G8, desactivado por defecto), «votación anónima» (los votos son publicaciones que leen los miembros).
