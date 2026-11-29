# Propuesta de cambio: verificación con ZKPassport y nombre verificado (29/11/2026)

Estado: borrador para revisión del abogado (OD-8). **No modifica ningún texto en vigor.** Afecta a `docs/legal/privacy-policy.md`, `docs/legal/drafts/ANEXO_II_privacidad_alpha.md` y a la página `/docs/privacy` (`lib/docs/pages/legal.ts`), que hoy no mencionan ZKPassport.

> Redactado con Claude a petición del titular. No es asesoramiento jurídico; debe revisarlo un abogado antes de aplicarlo.

## Qué cambia en el producto

1. Cada cuenta se verifica una vez con la app de ZKPassport: el móvil lee el chip del pasaporte o DNI y compara la cara con la foto. Esa comparación ocurre en el móvil de la persona; Ledger Chat no recibe la foto ni datos biométricos.
2. Ledger Chat recibe una prueba criptográfica con el nombre, los apellidos, la fecha de nacimiento y la nacionalidad. En el servidor, esos datos solo existen en memoria durante la comprobación.
3. Se conservan:
   - dos huellas cifradas (HMAC con clave secreta) que impiden una segunda cuenta para el mismo documento o la misma persona;
   - **el nombre verificado**: el primer nombre y la inicial del primer apellido (p. ej. «Stefan C.»).
4. El nombre verificado se muestra a todos los usuarios de Ledger Chat junto a un tick dorado, como nombre de perfil. No se puede editar desde la app.
5. Los @usernames solo pueden elegirlos cuentas verificadas. Los de cuentas no verificadas se liberan.
6. La tarjeta de identidad completa (nombre, apellidos, fecha de nacimiento enmascarada, nacionalidad) se guarda cifrada solo en el dispositivo de la persona.

## Filas propuestas para la tabla «Qué tratamos y por qué»

| Dato | Finalidad | Base jurídica (a confirmar por el abogado) | Conservación |
| --- | --- | --- | --- |
| Prueba de ZKPassport (nombre, apellidos, fecha de nacimiento, nacionalidad) | Comprobar que la cuenta es de una persona real y única | Contrato, art. 6.1.b; o interés legítimo en prevenir cuentas falsas y abuso, art. 6.1.f | Solo en memoria durante la comprobación; no se almacena |
| Huellas cifradas del documento y de la persona | Impedir una segunda cuenta para la misma persona | Interés legítimo, art. 6.1.f (ponderación pendiente) | Mientras exista la cuenta |
| Nombre verificado (primer nombre + inicial del apellido) | Mostrar a los demás con quién hablan, con el tick dorado | Contrato, art. 6.1.b | Mientras exista la cuenta; se borra al eliminarla |

## Texto propuesto (sección nueva «Verificación de identidad»)

> Para usar Ledger Chat verificas una vez tu identidad con la app ZKPassport. Tu móvil lee el chip de tu pasaporte o DNI y compara tu cara con su foto; esa comparación se hace en tu móvil y no nos llega ninguna imagen ni dato biométrico. Nosotros recibimos una prueba con tu nombre, apellidos, fecha de nacimiento y nacionalidad, la comprobamos y no la guardamos. Conservamos dos huellas cifradas que nos permiten rechazar una segunda cuenta para el mismo documento o la misma persona, y tu nombre verificado (tu primer nombre y la inicial de tu apellido), que los demás usuarios ven junto a un tick dorado. Ese nombre no se puede editar en la app; si tu nombre legal cambia, escríbenos al contacto de privacidad y podrás verificarte de nuevo con tu documento actual.

## Puntos que debe decidir el abogado

1. **Rectificación (art. 16 RGPD).** En la app el nombre no se puede cambiar, pero la persona tiene derecho a rectificarlo si es inexacto (p. ej., cambio legal de nombre). Propuesta: rectificación a petición, volviendo a verificar con el documento actual. Conviene confirmar que «no editable en la app» es compatible.
2. **Base jurídica** de las huellas (interés legítimo) y del nombre público (contrato): falta la ponderación escrita.
3. **¿Categoría especial o dato de identificación reforzada?** La nacionalidad no se almacena, pero sí se procesa en memoria; confirmar que no hace falta base del art. 9.
4. **EIPD (DPIA).** La verificación de identidad a escala y la publicación del nombre probablemente requieren actualizar `docs/legal/dpia.md`.
5. **Proveedor.** ZKPassport actúa en el móvil del usuario; confirmar si hay encargo de tratamiento o si es una herramienta del propio usuario.
6. **Usernames liberados.** Avisar a los afectados (cuentas no verificadas) antes de liberar sus @usernames, si el abogado lo considera necesario.
