# Registro, mapa de superficie, reglas propias y permisos de la CI · 23-dic-2026

- **Registro:** `docs/audit/AUDITORIA_TOTAL/REGISTRO.md`, con los hallazgos AT-000 a AT-015.
- **Superficie:** `scripts/audit/surface.mjs` y `SUPERFICIE.md`. `surface.test.ts` falla si aparece una pista nueva.
- **Reglas de semgrep:** 12, en `scripts/audit/semgrep/`. Todavía no corren en la CI. `hl-mint-drops-device` señalaba AT-002 en el código anterior al arreglo y ya no lo hace.
- **CI (AT-012):** `ci`, `perf`, `system-core` y `production-pipeline` declaran permisos mínimos.
- **Prompt de la auditoría:** los fallos abiertos dejan de describirse en el repositorio, que es público.

## Evidencia
`test/unit/security` y `test/unit/ops`: 450 de 450. Los cuatro workflows se leen como YAML válido.

## No verificado
Que los cuatro workflows terminen bien con los permisos nuevos: lo dirá la CI de este PR.
