# Registro de restauraciones

Una copia vale lo que diga la última línea de esta tabla.

| Fecha | Qué se restauró | Tamaño | Copiar | Restaurar | Resultado |
|---|---|---|---|---|---|
| 2026-12-24 | Local, datos inventados | 2171 MB, 5.382.377 filas | 6,2 s | 15,9 s | Idéntica tabla por tabla; la app funciona encima |
| 2026-12-24 | Local, datos inventados | 1783 MB, 5.382.377 filas | 5,9 s | 17,9 s | Idéntica; la app funciona |
| 2026-12-24 | Local, datos inventados | 1783 MB, 5.382.377 filas | 6,5 s | 16,7 s | Idéntica; la app funciona |

**Pendiente: una copia real de producción.** La hace el operador con la guía de `docs/runbooks/backup.md`. Hasta entonces no se sabe si las copias de Railway sirven.
