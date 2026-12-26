# Ficha 216: exportar un chat

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 216
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 70, sobre `main` en 9d1465a. Se revierte con una palabra del operador. Tampoco toca identidad, moderación ni datos de nuestro servidor: el archivo se hace en el dispositivo y no se sube a ninguna parte.

## 1. Hoy (comprobado con `git grep`)

- **Copia de todo el historial** (031 y 032, `components/chat/settings/HistoryBackupSheet.tsx`): todos los chats y mensajes que guarda este navegador (`snapshotChatHistory`, `lib/chat/indexeddb.ts`), sellados con una frase (`lib/backup/encrypted-archive.ts`: Argon2id y AES-256-GCM desde el 26-dic-2026; antes, PBKDF2-SHA256 con 600 000 iteraciones) en un archivo `.lcarchive`. «Restaurar una copia» lo abre y suma, nunca borra; rechaza el archivo de otra cuenta.
- **«Exportar chat»** en la ficha del chat (`components/chat/ContactInfoPanel.tsx`, `exportChat`): un `.txt` **sin cifrar** con los mensajes ya cargados en pantalla, no todo el chat.
- `LedgerChatV2` tiene otra `exportChat` que no usa nadie; no se toca.
- **No existe** exportar un solo chat entero ni cifrado. Los mensajes de un chat se guardan bajo `conversationId = dm-<chat>` (también los grupos, con su id).

## 2. Qué hace (tras esta ola)

- «Exportar chat» abre la hoja **«Exportar un chat»** (`components/chat/settings/ChatExportSheet.tsx`): el chat con su nombre, la frase y su repetición, dos notas y «Exportar».
- Al exportar: lee la copia de este dispositivo, se queda solo con los mensajes y la fila de ese chat (`chatExportSnapshot`, `lib/backup/chat-export.ts`), la sella con la frase y el navegador la guarda donde guarda las descargas: `ledger-chat-<nombre>-<fecha>.lcarchive`.
- El archivo tiene la forma de la copia completa (`kind: 'chat-history'`, con la cuenta): **«Restaurar una copia» lo abre** en un dispositivo con la misma cuenta y añade ese chat.
- Se conserva el `.txt` (NORMA §1.6) como segunda opción, «Guardar como texto sin cifrar», que dice que cualquiera con el archivo puede leerlo y que solo lleva los mensajes ya cargados.
- Estados y casos límite: frase corta o de un solo carácter repetido (el mismo aviso que la copia completa); las dos frases distintas; un chat sin mensajes que mostrar («Nada que exportar todavía», no se descarga nada); un fallo del navegador («No se pudo exportar.»); mientras cifra, «Cifrando…» y el botón desactivado. Un nombre con barras, emoji o saltos de línea da un nombre de archivo limpio; uno vacío, «chat».

## 3. Datos

- Nada nuevo guardado. Lee IndexedDB (`HumanityLedgerChatDB`) y escribe un archivo local. Ni Prisma, ni sincronización, ni ajustes.

## 4. API

- Ninguna ruta nueva.

## 5. Privacidad

- Sale del dispositivo: nada. El archivo queda en la carpeta de descargas de la persona, cifrado con su frase; ni nosotros ni nadie lo abre sin ella. Nuestro servidor no ve nada nuevo (220 no cambia).
- Lleva los mensajes de ese chat que guarda este dispositivo y las referencias de sus fotos y archivos, como la copia completa; no lleva claves ni sesiones.
- La opción en texto sin cifrar lo dice en su propia fila.

## 6. Ajustes

- Ninguno.

## 7. Tests y criterio de aceptación

- `test/unit/settings/chat-export-board-216.test.ts`:
  - `chatExportSnapshot`: solo los mensajes y la fila de ese chat, con mayúsculas o minúsculas; conserva `kind` y la cuenta; descarta filas sin id; un grupo por su id.
  - Ida y vuelta: sellar con la frase y abrir con `openArchive` devuelve lo mismo; con otra frase falla; `restoreChatHistory` lo acepta como cualquier copia (sobre una base falsa en memoria).
  - `countVisibleMessages` no cuenta acuses ni mensajes de control, sí los de autodestrucción.
  - `chatExportFileName`: limpia el nombre, corta a 40, «chat» si queda vacío, fecha ISO, extensión `.lcarchive`.
  - Fuente: la hoja pasa todos sus textos por `t()`, sin `hover:`, usa la frase de `encrypted-archive`, y la ficha del chat abre la hoja desde «Exportar chat» con el `.txt` como segunda opción; harness `sheet=export-chat`.
- Aceptación: los cuatro tests de siempre en verde y este al 100 %; las claves nuevas en es/de/ru/zh.

## 8. Textos del tablero que cambian

- «Incluir archivos · + 120 MB» no se hace: las fotos y los archivos no se copian en el archivo (solo su referencia, como en la copia completa). La hoja lo dice.
- «Se guarda donde elijas» pasa a «donde tu navegador guarda las descargas»: una página web no elige carpeta.

## 9. Riesgos y lo que no se hace

- Meter las fotos y los archivos dentro: haría falta descargarlos y descifrarlos todos, con límites de tamaño; queda para otra ficha si el operador lo pide.
- Leer la copia completa para quedarse con un chat cuesta lo mismo que la copia completa; con historiales muy grandes tarda. Se acepta en esta ola.
