# Propuesta: el nombre del titular en los textos legales (23 de diciembre de 2026)

**Estado:** propuesta para el operador y su abogado (OD-8). **No aplicada.** Ningún texto vinculante ha cambiado.

## Qué se ha pedido y qué se ha hecho

El operador ha pedido quitar su nombre de los documentos de Ledger Chat. Está quitado de la documentación, de la página «Company», del pie de todas las páginas, de los correos, de las licencias (`LICENSE`, `LICENSE-MIT`, `NOTICE`, `TRADEMARKS.md`), de los metadatos y del código.

## Dónde sigue, y por qué

| Sitio | Motivo |
|---|---|
| `lib/constants/legalEntity.ts`, del que leen el aviso legal, los términos y la privacidad (`lib/docs/pages/legal.ts`) | Mientras no haya una empresa, el prestador del servicio y el responsable de los datos es una persona. La LSSI (art. 10) pide su nombre en el aviso legal y el RGPD (art. 13), la identidad del responsable en la privacidad. Cambiarlo es cambiar texto vinculante |
| `lib/i18n/docs/*.json`, una línea por idioma | La traducción del resumen de los términos, que se busca por ese mismo texto |
| Dos migraciones de `prisma/migrations` | Ya están aplicadas y Prisma comprueba su suma |
| Comentarios de `contracts/aztec/escrow` y `contracts/aztec/streams` | Las fuentes están fijadas a sus artefactos compilados. Cambian con la próxima compilación |
| El historial de git | Quitarlo obliga a reescribir la rama principal. No se hace sin una petición expresa |

## Cómo quitarlo del todo

1. **Constituir la S.L. (recomendado en `NOTA_PRELIMINAR_2026-11-19.md`).** Al inscribirla, un solo cambio lo quita de todos los textos legales:

```diff
--- a/lib/constants/legalEntity.ts
-  name: "<nombre de la persona>",
-  kind: "individual" as "individual" | "company",
+  name: "<razón social inscrita>",
+  kind: "company" as "individual" | "company",
-  taxId: null as string | null,
-  postalAddress: null as string | null,
+  taxId: "<NIF de la sociedad>" as string | null,
+  postalAddress: "<domicilio social>" as string | null,
```

2. **Hasta entonces,** el abogado puede valorar si basta otra forma de identificación en el aviso legal. Esta propuesta no lo afirma.

## Preguntas para el abogado

- ¿Puede el resumen de los términos decir «quien presta el servicio» y dejar el nombre solo en el aviso legal?
- ¿Bastan el nombre comercial y un enlace al aviso legal en el pie y en los correos de servicio? Es lo que hay desde hoy.
