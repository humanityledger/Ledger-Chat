# Mapa de integración de los diseños de Ledger Chat

13 de diciembre de 2026. Cada diseño del lienzo «Ledger Chat» (Claude Design) y el componente o la ruta del repositorio que sustituye o amplía. Lo genera el catálogo de 300 diseños; la norma está en `docs/design/NORMA.md` y los componentes base en `components/ledger-ds`.

Estados de integración: **Diseñado** (en el lienzo, sin código), **Base lista** (usa `components/ledger-ds`), **Integrado** (en producción con tests). Hoy ninguno está integrado: este documento es el plan.

| N.º | Diseño | Formato | Componente o ruta | Estado |
|---|---|---|---|---|
| 001 | Bienvenida sin asistencia | Móvil | `components/onboarding/OnboardingFlow.tsx` | Diseñado |
| 002 | Recuperar la cuenta | Móvil | `components/connect/ConnectView.tsx` | Diseñado |
| 003 | Persona verificada sin pasaporte | Móvil | `components/g8/HumanVerificationCenter.tsx` | Diseñado |
| 004 | Entrar en Ledger Chat | Escritorio | `components/connect/ConnectView.tsx` | Diseñado |
| 007 | Prueba humana del mosaico | Móvil | `components/connect/HumanGateCard.tsx` | Diseñado |
| 009 | Acceso a la beta | Escritorio | `components/beta/BetaGateView.tsx` | Diseñado |
| 011 | Abierto en otra pestaña | Escritorio | `components/chat/OpenElsewhere.tsx` | Diseñado |
| 012 | Dispositivo desconectado | Móvil | `components/chat/RevokedDeviceBanner.tsx` | Diseñado |
| 013 | Mantenimiento | Escritorio | `components/status/MaintenanceGate.tsx` | Diseñado |
| 024 | Dispositivos enlazados | Móvil | `components/link/LinkedDevicesPanel.tsx` | Diseñado |
| 025 | Mensajes sin conexión | Móvil | `components/chat/SyncStatusStrip.tsx` | Diseñado |
| 026 | Cambio de red de mensajes | Móvil | `lib/xmtp/backend.ts (pantalla nueva)` | Diseñado |
| 027 | Nuevo dispositivo: escanear | Móvil | `components/link/PhoneLinkScanner.tsx` | Diseñado |
| 028 | Aprobar un dispositivo nuevo | Móvil | `components/link/DeviceKeyApprover.tsx` | Diseñado |
| 030 | Sincronización del primer arranque | Escritorio | nueva | Diseñado |
| 031 | Copia de seguridad del historial | Móvil | `components/chat/settings/HistoryBackupSheet.tsx` | Diseñado |
| 040 | Historias en la lista de chats | Móvil | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 041 | Lista de chats en escritorio | Escritorio | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 042 | Filtros: no leídos, grupos, comunidades | Móvil | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 043 | Acciones al deslizar | Móvil | `components/chat/SwipeableConversationRow.tsx` | Diseñado |
| 044 | Chats archivados | Móvil | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 045 | Búsqueda global | Escritorio | `components/chat/LedgerChatSearchModal.tsx` | Diseñado |
| 047 | Primer uso: lista vacía | Móvil | `components/chat/ErrorState.tsx` | Diseñado |
| 048 | Novedades | Móvil | `components/chat/LedgerUpdatesTab.tsx` | Diseñado |
| 049 | Escáner universal | Móvil | `components/scan/UniversalScanModal.tsx` | Diseñado |
| 059 | Archivo grande reanudable | Móvil | `components/chat/LargeFileBubble.tsx` | Diseñado |
| 060 | Archivos y enlaces del chat | Móvil | `components/chat/ChatDetailsPanel.tsx` | Diseñado |
| 061 | Conversación en escritorio, tres columnas | Escritorio | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 062 | Conversación uno a uno | Móvil | `components/chat/MessageBubble.tsx` + `components/chat/ChatSurface.tsx` | Diseñado |
| 063 | Hoja de adjuntos | Móvil | `components/terminal/LedgerChatV2.tsx (composer)` | Diseñado |
| 064 | Menú de un mensaje | Móvil | `components/chat/ui/ContextMenu.tsx` | Diseñado |
| 065 | Emoji, stickers y reacciones | Móvil | `components/chat/ExpressionPicker.tsx` | Diseñado |
| 066 | Nota de voz | Móvil | `components/chat/CustomAudioPlayer.tsx` | Diseñado |
| 067 | Visor de fotos y vídeos | Móvil | nueva | Diseñado |
| 068 | Reenviar a… | Móvil | nueva | Diseñado |
| 069 | Mensajes guardados | Móvil | `components/chat/SavedMessagesModal.tsx` | Diseñado |
| 070 | Programar un mensaje | Móvil | `components/chat/ScheduleMessageSheet.tsx` | Diseñado |
| 071 | Mensajes temporales del chat | Móvil | `components/chat/BurnTimerSheet.tsx` | Diseñado |
| 072 | Números de seguridad | Móvil | `components/chat/EncryptionInfoSheet.tsx` | Diseñado |
| 073 | Información del contacto | Móvil | `components/chat/ContactInfoPanel.tsx` | Diseñado |
| 074 | Búsqueda dentro del chat | Móvil | `components/chat/InChatSearch.tsx` | Diseñado |
| 075 | Notas privadas | Móvil | `components/chat/PrivateNotesView.tsx` | Diseñado |
| 093 | Atajos de teclado | Escritorio | `components/chat/KeyboardShortcutsModal.tsx` | Diseñado |
| 117 | Comunidad con temas | Móvil | `components/chat/LedgerCommunitiesTab.tsx` | Diseñado |
| 118 | Mis comunidades | Móvil | `components/chat/LedgerCommunitiesTab.tsx` | Diseñado |
| 119 | Crear una comunidad | Móvil | `components/communities/CreateCommunitySheet.tsx` | Diseñado |
| 120 | Ajustes de la comunidad | Móvil | `components/communities/CommunityManage.tsx` | Diseñado |
| 121 | Miembros y roles | Móvil | `components/communities/MemberSheet.tsx` | Diseñado |
| 122 | Solicitudes de entrada | Móvil | `components/communities/CommunityManage.tsx` | Diseñado |
| 123 | Moderación | Móvil | `components/communities/CommunityManage.tsx` | Diseñado |
| 124 | Mensajes de un tema | Móvil | `components/communities/CommunityReader.tsx` | Diseñado |
| 147 | Ver una historia | Móvil | `components/chat/status/StoryViewer.tsx` | Diseñado |
| 148 | Crear una historia | Móvil | nueva | Diseñado |
| 149 | Quién ve tu historia | Móvil | nueva | Diseñado |
| 150 | Vistas de tu historia | Móvil | nueva | Diseñado |
| 151 | Respuesta a una historia | Móvil | `components/chat/status/StoryViewer.tsx` | Diseñado |
| 159 | Diagnóstico de llamada | Móvil | `components/chat/call/CallScreens.tsx` + `components/chat/LiveLatency.tsx` | Diseñado |
| 160 | Historial de llamadas | Móvil | `components/chat/LedgerChatCallHistory.tsx` | Diseñado |
| 161 | Llamada entrante | Móvil | `components/chat/call/CallScreens.tsx` | Diseñado |
| 162 | Videollamada | Móvil | `components/chat/call/CallScreens.tsx` | Diseñado |
| 163 | Llamada de grupo | Móvil | `components/chat/call/CallScreens.tsx` | Diseñado |
| 164 | Llamada que no conecta | Móvil | `components/chat/call/CallScreens.tsx` | Diseñado |
| 165 | Ajustes de llamadas | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 166 | Programar una llamada | Móvil | `components/chat/ScheduleMeetingSheet.tsx` | Diseñado |
| 182 | Bandeja de solicitudes | Móvil | `components/chat/ContactRequestsPanel.tsx` | Diseñado |
| 183 | Detalle de una solicitud | Móvil | `components/chat/ContactRequestsPanel.tsx` | Diseñado |
| 184 | Añadir un contacto | Móvil | `components/chat/LedgerChatUserSearch.tsx` | Diseñado |
| 185 | Código de contacto | Móvil | `components/chat/profile/ProfileShare.tsx` | Diseñado |
| 186 | Primer chat tras aceptar | Móvil | `components/chat/ContactRequestsPanel.tsx` | Diseñado |
| 187 | Solicitudes filtradas | Móvil | `components/chat/ContactRequestsPanel.tsx` | Diseñado |
| 199 | Ajustes | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 200 | Cuenta y perfil | Móvil | `components/chat/LedgerChatProfile.tsx` | Diseñado |
| 201 | Nombre de usuario y enlace | Móvil | `components/chat/LedgerChatProfile.tsx` | Diseñado |
| 202 | Seguridad | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 203 | Almacenamiento y datos | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 204 | Idioma | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 205 | Chats y mensajes temporales | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 206 | Bloqueados | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 207 | Privacidad granular | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 208 | Notificaciones | Móvil | `app/settings/notifications` | Diseñado |
| 209 | Ledger Relay propio | Móvil | `components/chat/settings/NodeChoiceSheet.tsx` | Diseñado |
| 225 | Tema | Móvil | `components/chat/ThemePickerSheet.tsx` | Diseñado |
| 226 | Tamaño del texto | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 227 | Fondo de los chats | Móvil | `components/chat/WallpaperPickerSheet.tsx` | Diseñado |
| 228 | Burbujas y densidad | Móvil | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 229 | Icono de la app | Móvil | nueva (iOS/Android nativo) | Diseñado |
| 230 | Tema oscuro, vista | Móvil | `components/chat/ThemePickerSheet.tsx` | Diseñado |
| 236 | Wallet en escritorio | Escritorio | `components/zk/wallet/WalletUI.tsx` | Diseñado |
| 237 | Inicio de la wallet | Móvil | `components/zk/wallet/WalletUI.tsx` | Diseñado |
| 238 | Crear la wallet privada | Móvil | `components/zk/WalletCreation.tsx` | Diseñado |
| 239 | Enviar un pago en un chat | Móvil | `components/chat/ZkMoneyModal.tsx` | Diseñado |
| 240 | Revisar antes de enviar | Móvil | `components/chat/PaymentDisclosure.tsx` | Diseñado |
| 241 | Enviando: prueba en curso | Móvil | `components/chat/ProvingStatus.tsx` | Diseñado |
| 242 | Pago enviado | Móvil | `components/chat/ZkMoneyModal.tsx` | Diseñado |
| 243 | Pago fallido: no se envió nada | Móvil | `components/chat/ZkMoneyModal.tsx` | Diseñado |
| 244 | Solicitar un pago | Móvil | `components/chat/PaymentRequestComposer.tsx` | Diseñado |
| 245 | Tarjeta de pago en el chat | Móvil | `components/chat/PaymentCard.tsx` | Diseñado |
| 246 | Tarjeta de solicitud en el chat | Móvil | `components/chat/PaymentRequestCard.tsx` | Diseñado |
| 247 | Recibir | Móvil | `components/zk/wallet/ReceiversCard.tsx` | Diseñado |
| 248 | Actividad de pagos | Escritorio | `components/settings/PaymentHistory.tsx` | Diseñado |
| 249 | Detalle de un pago | Móvil | `components/zk/wallet/WalletActivity.tsx` | Diseñado |
| 256 | Depositar desde Ethereum | Escritorio | `components/zk/wallet/oxide/OxideDeposit.tsx` | Diseñado |
| 258 | Comisión pública: consentimiento | Móvil | `components/zk/wallet/PublicFeeConsent.tsx` | Diseñado |
| 260 | Centro de seguridad de la wallet | Móvil | `components/zk/wallet/SecurityCenter.tsx` | Diseñado |
| 261 | Límites de la beta | Móvil | `components/beta/PaymentsAvailability.tsx` | Diseñado |
| 262 | Pagos nuevos en pausa | Móvil | `components/zk/PrivateWalletStatus.tsx` | Diseñado |
| 264 | Saldo privado y saldo público | Móvil | `components/zk/wallet/WalletUI.tsx` | Diseñado |
| 281 | Estado del servicio | Móvil | `components/status/StatusBoard.tsx` | Diseñado |
| 282 | Ayuda y reporte de problemas | Móvil | nueva | Diseñado |

109 de 300 diseñados. Los 191 restantes están en el catálogo del lienzo y se añaden aquí cuando se dibujan.

## Orden de integración

1. Base: `app/ledger-ds.css` y `components/ledger-ds` (este cambio). No cambia ninguna pantalla.
2. Pantallas de una pieza que ya existen y no tocan dinero: Estado, Novedades, Atajos, Archivados, Bloqueados, Idioma. Un PR por pantalla, con su test y captura en móvil y escritorio.
3. Ajustes y Apariencia (dentro de `LedgerSettingsFull.tsx`, por secciones).
4. Conversación y lista de chats (`LedgerChatV2.tsx`, `MessageBubble.tsx`): las de más uso; detrás de un ajuste hasta comparar rendimiento y memoria con los presupuestos de `docs/ops/slo.md`.
5. Comunidades, Llamadas, Solicitudes e Historias.
6. Wallet y pagos, al final: cada pantalla mantiene sus textos de `lib/payments/disclosure.ts` y sus tests de valor (`test/unit/aztec/*`, `test/unit/protocol/*`) sin cambiar ni una condición.

Las pantallas marcadas «nueva» no tienen componente: necesitan diseño de datos y de API antes que UI.
