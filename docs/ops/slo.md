# Objetivos de servicio

Reescrito el 24-12-2026. La página anterior prometía un 99,9 % que nadie medía. Estos son objetivos internos, no un compromiso con nadie.

| Qué | Objetivo | Cómo se mide hoy |
|---|---|---|
| La app contesta | 99,5 % al mes (3 h 39 min de margen) | Un vigilante de fuera (`alerts.md`). **Sin él no hay dato** |
| Se puede entrar | 99,5 % | `/status`, parte «entrada», con 90 días de historia |
| Los mensajes salen | Menos del 5 % de envíos fallidos en 24 h | `/api/status/alpha` |
| Los pagos se envían | Menos del 10 % de fallos en 24 h | `/api/status/alpha` |
| Enterarse de un fallo | Menos de 10 minutos | `lib/ops/watch.ts`, cada 5 minutos |
| Volver a la versión anterior | Menos de 10 minutos | Pendiente de un ensayo tuyo en Railway (`runbooks/rollback.md`) |
| Perder datos | Lo que vaya de la última copia al fallo | Depende de cada cuánto haya copias |

**Por qué 99,5 y no 99,9.** Con una sola instancia y una sola base de datos, 43 minutos al mes no dejan margen ni para un mal despliegue. Subirlo exige dos instancias y una base de datos con reserva: es dinero, y se decide con gente usándola.

**Si un mes se gasta más de la mitad del margen**, la semana siguiente solo entran arreglos.
