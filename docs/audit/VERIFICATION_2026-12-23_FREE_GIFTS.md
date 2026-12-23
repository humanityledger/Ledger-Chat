# Verificación: primera edición de los regalos (23 dic 2026)

Revisión interna. **No es una auditoría externa.** Los regalos se mandan de verdad entre dos cuentas, son gratis y los guarda Ledger Chat en su base de datos. No están en ninguna blockchain: `deployments/gifts.json` sigue con `enabled: false`, `contract: null` y `audit: null`.

| Qué | Cómo | Resultado |
|---|---|---|
| Reglas: dar, repetir, cogido, agotado, tres al día, bloqueos, pasar, enseñar, abrir | `test/unit/gifts/free.test.ts` | Pasa |
| La ruta: quien da sale de la sesión; sin sesión, 401; límites; interruptor; un error no cuenta nada de la base de datos | Mismo archivo | Pasa |
| Muchas personas a la vez (20 el mismo, 40 distintos, 25 por los últimos 9, 10 pases a la vez) | `scripts/gifts/free-db.ts` con la migración real en PostgreSQL 16 | 7 de 7. En local, con un adaptador sobre `pg`; con Prisma de verdad lo ejecuta la CI (`ethereum-access.yml`) |
| De principio a fin a 390 px: desde el perfil y desde el chat, caja, nota, perfil propio y ajeno, historia, quitar y poner, pasar, respuesta perdida, mensaje que no sale, tope del día, bloqueo | `scripts/ui/gifts-free-e2e.ts`: pantallas reales y reglas del servidor sobre tablas en memoria | 25 comprobaciones pasan; capturas revisadas a ojo |
| La versión en Base sigue funcionando | `scripts/ui/gifts-e2e.ts` | 22 comprobaciones pasan |
| Lo que guarda el servidor está dicho | «Lo que ve nuestro servidor», `/docs/data-inventory`, `docs/privacy/DATA_INVENTORY.md` | Hecho |

## No verificado

- En producción, con dos cuentas de verdad y XMTP. Es lo primero que hay que probar al desplegar.
- iPhone y Android de verdad.
- El texto legal (`lib/docs/pages/legal.ts`) no nombra estos datos: propuesta para el abogado (OD-8), no se ha tocado.

## Propuesta para el texto legal

> Regalos. Guardamos qué cuenta dio cada regalo, qué cuentas lo han tenido y cuándo, para que quien lo recibe pueda verlo y enseñarlo. La nota va cifrada en el chat y no la recibimos. Los regalos de la primera edición no tienen valor económico ni son un activo en una blockchain. Al borrar tu cuenta se borran los que tienes y tu dirección desaparece de los que diste.
