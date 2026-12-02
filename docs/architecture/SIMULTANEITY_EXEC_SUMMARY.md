# Resumen ejecutivo: cierre de simultaneidad (2 de diciembre de 2026)

**Estado en una frase.** Todo el código y las herramientas para cerrar están escritos y probados en CI, detrás de flags apagados. Faltan cuatro tareas que no se pueden hacer desde el código:

- subir el SDK de XMTP (necesita npm);
- probar con dos dispositivos reales;
- la prueba de carga en un staging de pago;
- 7 días de telemetría en producción.

**Qué tienen ya las personas usuarias:**

- todos sus chats en un dispositivo nuevo sin esperar a otro dispositivo (los 1:1 al momento; los grupos en cuanto hay un miembro en línea);
- mensajes en tiempo real entre sus dispositivos;
- leído, archivado, silenciado y borrado sincronizados;
- la misma cuenta Aztec en todos;
- cerca de un 60 % menos de peticiones por pestaña al servidor que antes de #369 (un 89 % menos con el SSE activo).

**Qué queda listo para activar:**

- el historial antiguo nativo de XMTP, con el SDK nuevo (control `check-sdk.mjs`, rollout 5 % → 25 % → 100 %);
- el canal SSE (≈ 0,054 pet./s por pestaña, con vuelta automática a sondeos);
- la medición exacta entre dos dispositivos (sonda de ida y vuelta);
- el motivo `spent_elsewhere` para dobles gastos entre dispositivos.

**Cómo se decide el cierre.** `node scripts/closure/verify-evidence.mjs` comprueba 12 criterios medibles (K1–K12), entre ellos:

- chats en un dispositivo nuevo en < 8 s;
- mensajes con p50 < 2 s y p95 < 3 s;
- 40.000 pestañas con < 0,5 % de errores;
- Aztec A1–A7 en verde.

Sale con 0 solo si todos pasan.

**Riesgos que no dependen de nosotros (documentados y vigilados):**

- el historial antiguo necesita otro dispositivo propio en línea (XMTP);
- un grupo necesita un miembro en línea (MLS);
- hay un límite de 10 instalaciones por inbox;
- el PXE tarda en mostrar el saldo en un dispositivo nuevo.

**Próximos pasos, en orden:**

1. Fusionar las ramas B3–B8.
2. Abrir una sesión con npm y subir el SDK (`docs/xmtp/SDK_UPGRADE_PR1.md`).
3. Validar con dos dispositivos (`docs/sync/TWO_DEVICE_VALIDATION.md`) y Aztec A1–A7 (`docs/aztec/NEW_DEVICE_PAYMENT_CHECK.md`).
4. Aprobar el staging para 40k (`docs/ops/LOAD_TEST_40K.md`) y activar el SSE por fases.
5. Tras 7 días al 100 %, pasar el verificador y firmar la declaración (`SIMULTANEITY_CLOSURE_PLAN.md` §7).

**Opcional, después del cierre:**

- servidor de historial propio (`historySyncUrl`);
- llevar el latido de presencia al SSE, para bajar de 0,054 a ≈ 0,014 pet./s por pestaña;
- una medida anónima del tiempo hasta el primer saldo del PXE.
