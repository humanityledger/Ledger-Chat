# Borrador para el abogado: moderación, notificación y acción, y recursos (16-12-2026)

**Estado:** borrador para el abogado y Stefan Antonio Cirisanu (OD-8). **No es texto vinculante.** No cambia `lib/docs/pages/legal.ts` ni ninguna página pública. Describe lo que el código hace desde la rama `claude/moderation-and-support` y propone texto para revisar.

## 1. Por qué

Ledger Chat aloja contenido de terceros en tres sitios: comunidades públicas (nombre, descripción, miembros), estados y, en las comunidades antiguas, publicaciones guardadas en el servidor. Eso probablemente lo convierte en un **servicio de alojamiento de datos** según el Reglamento (UE) 2022/2065 (Ley de Servicios Digitales). Para esos servicios, el reglamento pide además:

- un mecanismo de notificación y acción (art. 16);
- una declaración de motivos (art. 17);
- aviso a las autoridades cuando se sospeche de un delito que amenace la vida o la seguridad de las personas (art. 18).

Las micro y pequeñas empresas quedan exentas de algunas obligaciones (por ejemplo, el informe público del art. 15), pero no de estas tres.

**A confirmar por el abogado:**
- la calificación exacta del servicio (alojamiento o plataforma en línea);
- el Estado miembro de establecimiento y su coordinador de servicios digitales;
- si hace falta un representante legal.

## 2. Lo que el código hace ya

| Obligación | En el código |
|---|---|
| Notificación (art. 16) | Denunciar un mensaje, una cuenta, un miembro o una comunidad desde la app (`/api/moderation/report`). Se guardan el motivo, el objetivo y, si la persona lo elige, el texto que ve. Además, tickets en `/support` para cualquier otra notificación. |
| Acción | Panel del operador `/operator`: ocultar, congelar o retirar una comunidad; suspender a una persona (todas sus wallets y documentos verificados); resolver denuncias. Cada acción queda registrada con su motivo (`ModerationAction`). |
| Declaración de motivos (art. 17) | Los miembros de una comunidad congelada o retirada ven quién actuó y el motivo. Una persona suspendida recibe el motivo y la fecha de fin en cada acción bloqueada. |
| Recurso | «Recurrir» abre un ticket de categoría «recurso» con la comunidad. Una persona suspendida conserva el acceso a su cuenta y a su dinero, y puede abrir tickets. |
| Menores (art. 18 y normas de las tiendas) | El motivo «Un menor está en riesgo o está sexualizado» escala en la primera denuncia, avisa por webhook y abre un ticket urgente. |
| Conservación de pruebas | Retirar una comunidad no borra sus datos. La propietaria no puede borrar una comunidad congelada o retirada. |
| Cifrado | El servidor no lee los mensajes cifrados. Solo recibe el texto que quien denuncia decide adjuntar. |

## 3. Propuesta de texto para revisar

**Para las Condiciones, §6 «Acceptable use»: una cláusula nueva sobre moderación**

> We may hide a public community from Discover, freeze it, or remove it, and we may suspend a person's access to communities and stories, when we have reason to believe it breaks these Terms or the law. We tell the people affected what we did and why, in the app. Removing a community keeps its data for as long as the decision can be appealed or the law requires. A suspension does not block access to your account or your money. You can appeal any decision from Support in the app; a person reviews every appeal.

**Para una página pública de contacto (art. 11 y 12)**

> Point of contact for authorities and users: [dirección de correo que decida Stefan]. Languages: English, Spanish. To report illegal content, use Report in the app or write to that address with: where the content is (link or community name), why you believe it is illegal, your name and email (optional for reports of child sexual abuse material), and a statement that you believe the report is accurate and complete.

**Para la política de privacidad**

> When you report a message, we receive a fingerprint of it and the reason. We receive its text only if you choose to attach it. Support tickets are read by Ledger Chat and are not end-to-end encrypted. We keep reports, tickets and moderation decisions for [plazo que decida Stefan; propuesta: 180 días tras resolver, salvo obligación legal o recurso pendiente].

## 4. Decisiones abiertas

1. **Dirección de contacto:** la del art. 11/12 y quién la atiende. Hoy es `humanityledger@icloud.com`.
2. **Plazo de conservación** de evidencias, tickets y decisiones.
3. **Recurso sin cuenta:** cómo recurre quien no puede abrir cuenta nueva (correo o formulario público).
4. **Autoridades:** procedimiento para el art. 18 y para el material de abuso sexual infantil (a quién se avisa y en qué plazo).
5. **Transparencia:** si se publicará, aunque sea de forma voluntaria, un recuento anual de denuncias y acciones.
