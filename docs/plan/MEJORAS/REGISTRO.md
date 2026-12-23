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
| X-01 | Traducciones por fragmentos | PR abierto | #684 | Choques de i18n en casi cada ola (#659, #671, #672 el 23-dic) | Se mide la semana siguiente a la fusión |
| X-03 | Plantilla de PR: qué y por qué, medición, carril | PR abierto | #685 | Solo la lista de seguridad (que cita un `routes.csv` inexistente: anotado para la auditoría) | — |
| X-80 | CI: seis workflows ya no corren dos veces por commit; el push nuevo cancela el viejo | PR abierto | #687 | 51–83 checks por PR; mediana de 142 min hasta los 4 obligatorios en verde; 22 de 23 PR fusionados antes | Se mide en los 10 PR siguientes |

## Estado verificado del resto (orden de partida de la Parte 6)

| Id | Mejora | Estado en el código (23-dic) |
|----|--------|------------------------------|
| R-base | Línea base de rendimiento | Pendiente. Hace falta un navegador con perfil de CPU y red. Desde la sesión en la nube no se puede medir `/chat` (bloqueo por país de EE. UU.) |
| X-20 | Inventario de estado en proceso | A comprobar. Candidato conocido: `lib/chat/onionQueue.ts` («en proceso»). El hub de eventos usa Redis entre instancias (`lib/events/hub.ts`) |
| M-055 | Reintentos únicos | Parcial: solo en `lib/xmtp/client.ts`; no hay un helper común |
| X-40 | Límites de error por zona | Pendiente: solo `app/error.tsx` y `app/global-error.tsx` (por ruta), ningún `ErrorBoundary` por zona |
| M-081 | Catálogo único de errores | Parcial: existe `lib/errors/catalog.ts`; falta comprobar que todos los errores visibles salgan de ahí |
| M-014 | Aztec fuera del bundle de `/chat` | A comprobar: hay `dynamic(() => import(…))` en `LedgerChatV2.tsx` y `EthereumWalletLoader.tsx`; falta medir el bundle |
| M-013 | Partir `LedgerChatV2.tsx` | Pendiente |
| X-22 | Consultas e índices | Pendiente (necesita un sandbox de Railway con datos sintéticos) |
| X-41 | Bandeja de salida única | Pendiente: ningún módulo común de cola de salida |
| M-012 | Virtualización de la lista de chats | Pendiente: ninguna librería ni ventana propia |
| M-015 | Presupuesto de bundle en CI | Pendiente |
| X-21 | Tres réplicas en sandbox | Pendiente |
| M-075 | Prueba de carga de 10k | Pendiente: no hay guion de k6/autocannon/artillery en el repo |
| X-29 | Modelo de capacidad y coste | Pendiente |
| M-045 | Onboarding por invitación | A comprobar |
| M-067 | Aviso de dispositivo nuevo | A comprobar: `hooks/useOwnDevicesCoverage.ts` y `lib/events/kinds.ts` tocan los dispositivos propios |
| M-082 | Diagnóstico exportable | Pendiente |
| M-008 | `transition-all` restantes | Parcial: quedan 19 en `components/` y `app/` (sin contar el CSS compilado) |
| M-009 | `content-visibility` en la lista | Parcial: está en `app/globals.css`; falta la prueba en Safari |
| M-017 | Tope de memoria del historial local | Pendiente |
| M-018 | `decoding="async"` en imágenes | Parcial: en 7 componentes; falta el inventario del resto y los tamaños fijos |
| M-020 | Modo de datos reducidos | Pendiente |
| M-057 | Búsqueda local indexada | Parcial: búsqueda local de la ola 045 (`test/unit/chat/local-search-boards-045-046.test.ts`); falta índice en worker y medición con 100k mensajes |
| M-073 | Migraciones en pre-deploy | Parcial: `MIGRATIONS_IN_PREDEPLOY` en `start.sh`; falta el patrón expandir-migrar-contraer probado en sandbox |
| M-083 | `/status` | Parcial: existe `app/status/page.tsx`; falta comprobar que diga la verdad de XMTP |
| M-087 | Centro de ayuda con búsqueda | Pendiente |
| X-12 | Service worker | A comprobar: se registra uno (`app/layout.tsx`, `components/layout/ClientLayout.tsx`, `lib/push/usePushNotifications.ts`); falta revisar su estrategia de caché |
| X-43 | Interruptores | Existe `lib/flags/rollout.ts`: inventario pendiente |

Las demás mejoras de la Parte 5 (pagos M-025 a M-044, onboarding, ayuda, cripto-agilidad) siguen pendientes de verificar, en el orden de la puntuación.
