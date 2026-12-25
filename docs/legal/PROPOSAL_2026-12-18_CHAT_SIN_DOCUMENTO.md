# Propuesta legal: chatear sin documento (18-dic-2026)

**Estado (25-dic-2026):** los tres cambios están en `lib/docs/pages/legal.ts` desde que el operador fusiona el PR que los trae; hasta entonces no valen. Se añadió una frase, en los Términos y en la política: la app de Google Play no tiene wallet ni pagos. Las tres preguntas para el abogado siguen abiertas.

Contexto: el 18-dic-2026 el operador decide encender `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on` (con `NEXT_PUBLIC_HUMAN_GATE=1`). Una cuenta se abre con passkey y chatea sin ZKPassport. ZKPassport sigue siendo obligatorio para el sello verificado, para entrar en una beta de pagos y para enviar cUSDC. Ver `docs/design/CHAT_WITHOUT_DOCUMENT.md`.

Mientras el interruptor esté encendido y estos textos no se hayan cambiado, los Términos dicen algo que el código ya no hace.

## Cambios propuestos en `lib/docs/pages/legal.ts`

**Línea 93 (qué es Ledger Chat)**

- Hoy: "Ledger Chat is a messenger for verified people. Each account belongs to one person, verified once with ZKPassport, and is opened with a passkey kept on that person's own devices."
- Propuesta: "Ledger Chat is a messenger. Each account is opened with a passkey kept on that person's own devices. A person may verify once with ZKPassport to show the verified seal, and must do so before joining a payments beta or sending private payments."

**Línea 106 (una cuenta por persona)**

- Hoy: "You may hold only one account. You must verify with a passport or identity document that is genuinely yours, and you must not try to open a second account with another document."
- Propuesta: "You may hold only one account. If you verify, you must use a passport or identity document that is genuinely yours, and you must not try to verify a second account with another document. Opening several accounts to evade a block, a suspension or these Terms is not allowed."

**Línea 113 (cómo se abre la cuenta)**

- Hoy: "Your account is opened with a passkey created on your own device after you verify with ZKPassport. …"
- Propuesta: "Your account is opened with a passkey created on your own device. Verifying with ZKPassport is needed for the verified seal, to join a payments beta and to send private payments. …" (el resto, igual).

## Para decidir con el abogado

1. Si "una cuenta por persona" sigue siendo obligación contractual para cuentas no verificadas, o solo para las verificadas.
2. Si la política de privacidad (filas de la línea 224–226) necesita decir que estos datos solo se tratan cuando la persona decide verificarse.
3. Fecha de entrada en vigor y aviso a los usuarios actuales.
