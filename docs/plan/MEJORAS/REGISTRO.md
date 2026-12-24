# Registro del programa de mejoras (desde el 23-dic-2026)

Programa: `docs/plan/PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md`. Estado comprobado en el código de `main` el 23-dic-2026 (sesión 1) con búsquedas en el repo. «A comprobar» significa que la búsqueda no basta y la mejora empieza leyendo el código.

Estados posibles:
- pendiente;
- ya hecha (evidencia);
- parcial (qué falta);
- a comprobar;
- en curso;
- PR abierto;
- fusionado;
- descartada (por qué);
- carril de otro programa;
- espera decisión del operador.

## Hechas o en PR en la sesión 1

| Id | Mejora | Estado | PR | Antes | Después |
|----|--------|--------|----|-------|---------|
| X-01 | Traducciones por fragmentos | fusionado | #684 | Choques de i18n en casi cada ola (#659, #671, #672 el 23-dic) | Se mide la semana siguiente a la fusión |
| X-03 | Plantilla de PR: qué y por qué, medición, carril | fusionado | #685 | Solo la lista de seguridad (que cita un `routes.csv` inexistente: anotado para la auditoría) | — |
| X-80 | CI: seis workflows ya no corren dos veces por commit; el push nuevo cancela el viejo | fusionado | #687 | 51–83 checks por PR; mediana de 142 min hasta los 4 obligatorios en verde; 22 de 23 PR fusionados antes | Se mide en los 10 PR siguientes |

## Sesiones 2 y 3 (23-dic-2026)

| Id | Mejora | Estado | PR | Antes | Después |
|----|--------|--------|----|-------|---------|
| X-20 | Inventario de estado en proceso + historias que resucitaban con dos instancias | fusionado | #692 | Una historia borrada seguía visible hasta 24 h en otra instancia | 0 (test con dos instancias). Cuatro casos de seguridad pasados a la auditoría (`ESTADO_EN_PROCESO.md`) |
| M-055 | Reintentos comunes (`lib/net/retry.ts`) + stream del chat con fluctuación | PR abierto | #694 | 1.000 clientes cortados a la vez volvían en el mismo instante | Repartidos en más de 10 franjas de 100 ms |
| X-40 | Límites de error por zona (contacto, ajustes, solicitudes) | PR abierto | #696 | 0 zonas: un fallo en un panel tumbaba la app y se mostraba `error.message` | 3 zonas; nunca el texto del error |
| M-008 | Sin `transition-all` | PR abierto | #699 | 19 | 0 (test) |
| M-018 | `decoding="async"` en el chat; lazy solo con tamaño fijo | PR abierto | #700 | 25 imágenes del chat decodificadas en el hilo principal | 0 (test) |

## Estado verificado del resto (orden de partida de la Parte 6)

| Id | Mejora | Estado en el código (23-dic) |
|----|--------|------------------------------|
| R-base | Línea base de rendimiento | Pendiente. Hace falta un navegador con perfil de CPU y red. Desde la sesión en la nube no se puede medir `/chat` (bloqueo por país de EE. UU.) |
| X-20 | Inventario de estado en proceso | Hecho: #692 (fusionado) |
| M-055 | Reintentos únicos | Helper y primer uso: #694. Falta migrar los `fetch` del cliente que fallan a la primera |
| X-40 | Límites de error por zona | 3 zonas: #696. Siguientes: visor de fotos, llamadas, hilo |
| M-081 | Catálogo único de errores | Parcial: existe `lib/errors/catalog.ts`; falta comprobar que todos los errores visibles salgan de ahí |
| M-014 | Aztec fuera del bundle de `/chat` | Medido el 24-12-2026: no está en la primera descarga (128 KB, menos que la portada). Carril de operaciones |
| M-013 | Partir `LedgerChatV2.tsx` | Pendiente |
| X-22 | Consultas e índices | Pendiente (necesita un sandbox de Railway con datos sintéticos) |
| X-41 | Bandeja de salida única | Pendiente: ningún módulo común de cola de salida |
| M-012 | Virtualización de la lista de chats | Pendiente: ninguna librería ni ventana propia |
| M-015 | Presupuesto de bundle en CI | PR abierto por el carril de operaciones (`perf/budgets.json`, 11 páginas, 10 % de margen) |
| X-21 | Tres réplicas en sandbox | Pendiente |
| M-075 | Prueba de carga de 10k | Pendiente: no hay guion de k6/autocannon/artillery en el repo |
| X-29 | Modelo de capacidad y coste | Pendiente |
| M-045 | Onboarding por invitación | A comprobar |
| M-067 | Aviso de dispositivo nuevo | A comprobar: `hooks/useOwnDevicesCoverage.ts` y `lib/events/kinds.ts` tocan los dispositivos propios |
| M-082 | Diagnóstico exportable | Pendiente |
| M-008 | `transition-all` restantes | Hecho: #699 |
| M-009 | `content-visibility` en la lista | Parcial: está en `app/globals.css`; falta la prueba en Safari |
| M-017 | Tope de memoria del historial local | Pendiente |
| M-018 | `decoding="async"` en imágenes | Chat, comunidades y regalos: #700. Falta la landing y fijar alto a las imágenes del hilo |
| M-020 | Modo de datos reducidos | Pendiente |
| M-057 | Búsqueda local indexada | Parcial: búsqueda local de la ola 045 (`test/unit/chat/local-search-boards-045-046.test.ts`); falta índice en worker y medición con 100k mensajes |
| M-073 | Migraciones en pre-deploy | Parcial: `MIGRATIONS_IN_PREDEPLOY` en `start.sh`; falta el patrón expandir-migrar-contraer probado en sandbox |
| M-083 | `/status` | Parcial: existe `app/status/page.tsx`; falta comprobar que diga la verdad de XMTP |
| M-087 | Centro de ayuda con búsqueda | Pendiente |
| X-12 | Service worker | A comprobar: se registra uno (`app/layout.tsx`, `components/layout/ClientLayout.tsx`, `lib/push/usePushNotifications.ts`); falta revisar su estrategia de caché |
| X-43 | Interruptores | Existe `lib/flags/rollout.ts`: inventario pendiente |

Las demás mejoras de la Parte 5 (pagos M-025 a M-044, onboarding, ayuda, cripto-agilidad) siguen pendientes de verificar, en el orden de la puntuación.

**Aviso de carril (24-12-2026).** El carril de operaciones (`docs/ops/REGISTRO_OPERACIONES.md`) lleva la vigilancia, las copias, los despliegues, Redis y la base de datos, los flujos programados y el tope de peso. M-012, M-013 y M-017 siguen libres.
