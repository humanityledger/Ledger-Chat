# Tablas que parecen sin uso

> **Corregido el 24-12-2026.** Esta página decía que `DirectMessage` y `PendingChatMessage` no las usaba nadie y que se iban a borrar. **Es falso:** guardan los mensajes que esperan a que un dispositivo vuelva (`app/api/chat/direct`, `app/api/chat/queue`). Borrarlas pierde mensajes.

No hay ninguna migración preparada para borrar tablas. Antes de proponer una:

1. Busca su uso con sus dos formas, `prisma.modelo` y `(prisma as any).modelo`, y también en SQL (`"Modelo"`).
2. Mira en producción si tiene filas. Lo hace el operador.
3. Exporta lo que haya con `scripts/export-before-drop.ts`.
4. Una tabla por migración, con su línea `-- contract:` (`docs/runbooks/rollback.md`), y después de que ninguna versión en uso la lea.

Una búsqueda rápida del 24-12-2026 da unas 54 de 125 sin uso directo. Está sin comprobar una por una, así que no se listan aquí.
