"""The 300 Ledger Chat designs: (area, name, format, file or None). Format: M = móvil 390×844, E = escritorio 1440×900.
The 55 already on the canvas carry their file; the rest are filled in waves."""

DONE = {
    'Main': 'Bienvenida sin asistencia', 'Migracion': 'Cambio de red de mensajes', 'Recuperar': 'Recuperar la cuenta',
    'Dispositivos': 'Dispositivos enlazados', 'Bandeja': 'Mensajes sin conexión', 'ArchivoGrande': 'Archivo grande reanudable',
    'ArchivosChat': 'Archivos y enlaces del chat', 'Comunidad': 'Comunidad con canales', 'Notificaciones': 'Notificaciones',
    'Llamada': 'Diagnóstico de llamada', 'Privacidad': 'Privacidad granular', 'Verificacion': 'Persona verificada sin pasaporte',
    'Estado': 'Estado del servicio', 'Ayuda': 'Ayuda y reporte de problemas', 'Relay': 'Ledger Relay propio',
}

AREAS = [
    ('Entrada y cuenta', [
        ('Main', 'M'), ('Recuperar', 'M'), ('Verificacion', 'M'),
        ('Entrar en Ledger Chat', 'E', 'Connect'), ('Entrar con una wallet de Ethereum', 'M'), ('Firma rechazada en la wallet', 'M'),
        ('Prueba humana del mosaico', 'M', 'Mosaico'), ('Mosaico no superado', 'M'), ('Acceso a la beta', 'E', 'BetaAcceso'),
        ('Solicitud de beta enviada', 'M'), ('Abierto en otra pestaña', 'E', 'OtraPestana'), ('Dispositivo desconectado', 'M', 'Revocado'),
        ('Mantenimiento', 'E', 'Mantenimiento'), ('Recuperación: llave no encontrada', 'M'), ('Recuperación completada', 'M'),
        ('Avales: pedir un aval', 'M'), ('Avales: dar un aval', 'M'), ('Cuenta veterana: comprobando', 'M'),
        ('Verificación completada', 'M'), ('Borrar la cuenta: confirmación', 'M'), ('Aceptar los términos de la beta', 'M'), ('Elegir idioma al empezar', 'M'), ('Sesión caducada', 'M'),
    ]),
    ('Dispositivos y sincronización', [
        ('Dispositivos', 'M'), ('Bandeja', 'M'), ('Migracion', 'M'),
        ('Nuevo dispositivo: escanear', 'M', 'EnlazarEscanear'), ('Aprobar un dispositivo nuevo', 'M', 'EnlazarAprobar'),
        ('Enlace caducado', 'M'), ('Sincronización del primer arranque', 'E', 'SyncInicial'), ('Copia de seguridad del historial', 'M', 'CopiaHistorial'),
        ('Restaurar una copia', 'M'), ('Desconectar un dispositivo: confirmación', 'M'), ('Cambio de red: contacto ya migrado', 'M'),
        ('Cambio de red: aviso en la lista de chats', 'M'), ('Conflicto: mensaje enviado desde otro dispositivo', 'M'), ('Dispositivo nuevo detectado', 'M'), ('Límite de 10 dispositivos', 'M'), ('Qué se trae a un dispositivo nuevo', 'M'),
    ]),
    ('Lista de chats y navegación', [
        ('HistoriasLista', 'M'),
        ('Lista de chats en escritorio', 'E', 'EscritorioLista'), ('Filtros: no leídos, grupos, comunidades', 'M', 'ChatsFiltros'),
        ('Acciones al deslizar', 'M', 'ChatsDeslizar'), ('Chats archivados', 'M', 'ChatsArchivados'), ('Búsqueda global', 'E', 'BusquedaGlobal'),
        ('Búsqueda sin resultados', 'M'), ('Primer uso: lista vacía', 'M', 'ChatsVacio'), ('Novedades', 'M', 'Novedades'),
        ('Escáner universal', 'M', 'Escaner'), ('Escáner: código no reconocido', 'M'), ('Permiso de cámara denegado', 'M'),
        ('Carpetas de chats', 'M'), ('Chats silenciados', 'M'), ('Nuevo chat', 'M'), ('Cargando la lista', 'M'), ('Selección múltiple en la lista', 'M'), ('Chats fijados', 'M'), ('Barra de navegación inferior', 'M'),
    ]),
    ('Conversación', [
        ('Bandeja', None), ('ArchivoGrande', 'M'), ('ArchivosChat', 'M'),
        ('Conversación en escritorio, tres columnas', 'E', 'ConversacionEscritorio'), ('Conversación uno a uno', 'M', 'Conversacion'),
        ('Hoja de adjuntos', 'M', 'Adjuntos'), ('Menú de un mensaje', 'M', 'MenuMensaje'), ('Emoji, stickers y reacciones', 'M', 'Expresiones'),
        ('Nota de voz', 'M', 'NotaVoz'), ('Visor de fotos y vídeos', 'M', 'VisorMedia'), ('Reenviar a…', 'M', 'Reenviar'),
        ('Mensajes guardados', 'M', 'Guardados'), ('Programar un mensaje', 'M', 'ProgramarMensaje'), ('Mensajes temporales del chat', 'M', 'Temporales'),
        ('Números de seguridad', 'M', 'NumerosSeguridad'), ('Información del contacto', 'M', 'InfoContacto'), ('Búsqueda dentro del chat', 'M', 'BuscarEnChat'),
        ('Notas privadas', 'M', 'NotasPrivadas'), ('Borrar para todos: confirmación', 'M'), ('Mensaje editado y borrado', 'M'),
        ('Selección múltiple', 'M'), ('Mensaje fijado', 'M'), ('Respuesta citada', 'M'), ('Hilo de respuestas', 'M'),
        ('Mensaje que no se pudo descifrar', 'M'), ('El contacto cambió de dispositivo', 'M'), ('Adjunto que falló', 'M'),
        ('Permiso de micrófono denegado', 'M'), ('Cámara para enviar una foto', 'M'), ('Editar una foto antes de enviar', 'M'),
        ('Visor de PDF', 'M'), ('Mensajes programados', 'M'), ('Denunciar un mensaje', 'M'), ('Chat con alguien sin verificar', 'M'),
        ('Cargando mensajes antiguos', 'M'), ('Atajos de teclado', 'E', 'Atajos'), ('Artículo: editor', 'E'), ('Artículo: lectura', 'E'),
        ('Enlace con vista previa desactivada', 'M'), ('Copiar el enlace de un mensaje', 'M'), ('Información de entrega de un mensaje', 'M'), ('Compartir un contacto', 'M'), ('Programar una reunión desde el chat', 'M'), ('Sticker en el chat', 'M'), ('Vídeo dentro del chat', 'M'), ('Escribiendo y presencia', 'M'),
    ]),
    ('Grupos', [
        ('Crear un grupo: miembros', 'M'), ('Crear un grupo: nombre y ajustes', 'M'), ('Detalles del grupo', 'M'),
        ('Conversación de grupo', 'E'), ('Añadir personas al grupo', 'M'), ('Permisos del grupo', 'M'),
        ('Enlace de invitación del grupo', 'M'), ('Salir del grupo: confirmación', 'M'), ('Te han quitado del grupo', 'M'),
        ('Grupo lleno', 'M'), ('Administradores del grupo', 'M'), ('Mensajes temporales del grupo', 'M'), ('Silenciar un grupo', 'M'),
    ]),
    ('Comunidades', [
        ('Comunidad', 'M'), ('Comunidades', 'M'), ('ComunidadCrear', 'M'), ('ComunidadAjustes', 'M'), ('ComunidadMiembros', 'M'),
        ('ComunidadSolicitudes', 'M'), ('ComunidadModeracion', 'M'), ('ComunidadTema', 'M'),
        ('Comunidad en escritorio', 'E'), ('Unirse con una invitación', 'E'), ('Publicaciones de un canal', 'E'),
        ('Perfil de un miembro', 'M'), ('Estadísticas para la administración', 'E'), ('Crear un canal', 'M'),
        ('Crear una comunidad: primeros canales', 'M'), ('Archivos de la comunidad', 'M'), ('Invitación caducada', 'M'),
        ('Solicitud de entrada enviada', 'M'), ('Normas de la comunidad', 'M'), ('Expulsar a un miembro: confirmación', 'M'),
        ('Modo lento activo', 'M'), ('Comunidad antigua en solo lectura', 'M'), ('Transferir la propiedad', 'M'),
        ('Encuesta en un canal', 'M'), ('Moderación: denuncias resueltas', 'M'), ('Invitaciones a comunidades recibidas', 'M'), ('Permisos de un rol', 'M'), ('Canal archivado', 'M'), ('Anuncio fijado', 'M'), ('Silenciar una comunidad', 'M'),
    ]),
    ('Historias', [
        ('HistoriasLista', None), ('HistoriaVisor', 'M'), ('HistoriaCrear', 'M'), ('HistoriaAudiencia', 'M'),
        ('HistoriaVistas', 'M'), ('HistoriaResponder', 'M'),
        ('Crear una historia con foto', 'M'), ('Historia caducada', 'M'), ('Historias archivadas', 'M'),
        ('Lista de quién puede ver', 'M'), ('Silenciar las historias de alguien', 'M'), ('Historias en escritorio', 'E'), ('Respuestas a tu historia', 'M'),
    ]),
    ('Llamadas', [
        ('Llamada', 'M'), ('LlamadasHistorial', 'M'), ('LlamadaEntrante', 'M'), ('Videollamada', 'M'), ('LlamadaGrupo', 'M'),
        ('LlamadaFallida', 'M'), ('LlamadasAjustes', 'M'), ('LlamadaProgramar', 'M'),
        ('Llamando', 'M'), ('Llamada minimizada', 'M'), ('Tarjeta de reunión en el chat', 'M'), ('Videollamada en escritorio', 'E'),
        ('Compartir pantalla', 'E'), ('Llamada de grupo en escritorio', 'E'), ('Sala de espera de una reunión', 'E'),
        ('Permisos de cámara y micrófono', 'M'), ('Llamada en espera', 'M'), ('Calidad baja', 'M'),
        ('Llamada terminada: resumen', 'M'), ('Unirse a una llamada por enlace', 'E'), ('Rechazar con un mensaje', 'M'), ('Ajustes de vídeo', 'M'), ('Relay lento durante la llamada', 'M'),
    ]),
    ('Contactos y solicitudes', [
        ('Solicitudes', 'M'), ('SolicitudDetalle', 'M'), ('SolicitudEnviar', 'M'), ('ContactoQR', 'M'),
        ('SolicitudAceptada', 'M'), ('SolicitudesFiltradas', 'M'),
        ('Lista de contactos', 'M'), ('Solicitud enviada, pendiente', 'M'), ('Solicitud rechazada', 'M'),
        ('Perfil público web', 'E'), ('Compartir tu perfil', 'M'), ('Editar un contacto', 'M'),
        ('Bloquear: confirmación', 'M'), ('Denunciar una cuenta', 'M'), ('Contactos en común', 'M'), ('Por qué no importamos tu agenda', 'M'), ('Invitar a quien no usa Ledger Chat', 'M'),
    ]),
    ('Ajustes', [
        ('Ajustes', 'M'), ('AjustesCuenta', 'M'), ('AjustesUsuario', 'M'), ('AjustesSeguridad', 'M'), ('AjustesAlmacenamiento', 'M'),
        ('AjustesIdioma', 'M'), ('AjustesChats', 'M'), ('AjustesBloqueados', 'M'), ('Privacidad', 'M'), ('Notificaciones', 'M'),
        ('Relay', 'M'),
        ('Ajustes en escritorio', 'E'), ('Diagnóstico de mensajería', 'M'), ('Últimos accesos', 'M'), ('Añadir una llave de acceso', 'M'),
        ('Bloqueo de la app', 'M'), ('Liberar espacio', 'M'), ('Exportar un chat', 'M'), ('Excepciones de notificaciones', 'M'),
        ('Nodo de Aztec', 'M'), ('Cookies y consentimiento', 'E'), ('Lo que ve nuestro servidor', 'M'), ('Accesibilidad', 'M'), ('Uso de datos', 'M'), ('Sobre Ledger Chat', 'M'), ('Licencias de código abierto', 'M'),
    ]),
    ('Apariencia', [
        ('Apariencia', 'M'), ('AparienciaTexto', 'M'), ('AparienciaFondo', 'M'), ('AparienciaDensidad', 'M'),
        ('AparienciaIcono', 'M'), ('AparienciaOscuro', 'M'),
        ('Tema oscuro en escritorio', 'E'), ('Más contraste', 'M'), ('Texto al 200 %', 'M'), ('Emoji del sistema o de la app', 'M'), ('Tamaño del texto en escritorio', 'E'),
    ]),
    ('Wallet y pagos', [
        ('Wallet en escritorio', 'E', 'WalletEscritorio'), ('Inicio de la wallet', 'M', 'WalletInicio'), ('Crear la wallet privada', 'M', 'WalletCrear'), ('Enviar un pago en un chat', 'M', 'PagoEnviar'),
        ('Revisar antes de enviar', 'M', 'PagoRevisar'), ('Enviando: prueba en curso', 'M', 'PagoProbando'), ('Pago enviado', 'M', 'PagoEnviado'), ('Pago fallido: no se envió nada', 'M', 'PagoFallido'),
        ('Solicitar un pago', 'M', 'PagoSolicitar'), ('Tarjeta de pago en el chat', 'M', 'PagoTarjeta'), ('Tarjeta de solicitud en el chat', 'M', 'PagoSolicitudTarjeta'), ('Recibir', 'M', 'WalletRecibir'),
        ('Actividad de pagos', 'E', 'WalletActividad'), ('Detalle de un pago', 'M', 'PagoDetalle'), ('Crear un acuerdo', 'M'), ('Acuerdo en el chat', 'M'),
        ('Reclamar un acuerdo', 'M'), ('Reembolsar un acuerdo', 'M'), ('Pago por tiempo', 'M'), ('Pago por tiempo en curso', 'E'),
        ('Depositar desde Ethereum', 'E', 'WalletDepositar'), ('Retirar a Ethereum', 'M'), ('Comisión pública: consentimiento', 'M', 'ComisionPublica'),
        ('Comisión: enlace para que paguen', 'M'), ('Centro de seguridad de la wallet', 'M', 'WalletSeguridad'), ('Límites de la beta', 'M', 'WalletLimites'),
        ('Pagos nuevos en pausa', 'M', 'PagosPausa'), ('Recarga necesaria para pagar', 'M'), ('Saldo privado y saldo público', 'M', 'WalletSaldos'),
        ('Mover a tu saldo público', 'M'), ('Activos disponibles', 'M'), ('WalletConnect: conectar', 'M'),
        ('WalletConnect: firmar', 'M'), ('WalletConnect: sesiones activas', 'M'), ('Wallet de Ethereum conectada', 'E'),
        ('Factura privada', 'M'), ('Propina en una comunidad', 'M'), ('Tesorería de la comunidad', 'E'),
        ('Pagos en el chat: privacidad', 'M'), ('Historial exportado', 'M'), ('Tokens de prueba de la beta', 'M'), ('Comprobante privado de un pago', 'M'), ('Pago recibido: aviso', 'M'), ('Pagar a alguien sin wallet', 'M'), ('Acuerdo vencido', 'M'),
    ]),
    ('Sistema, estado y ayuda', [
        ('Estado', 'M'), ('Ayuda', 'M'),
        ('Estado del servicio en la web', 'E'), ('Incidente: detalle', 'M'), ('Sin conexión en toda la app', 'M'),
        ('Error inesperado', 'M'), ('Aviso de actualización', 'M'), ('Artículo de ayuda', 'M'), ('Problema enviado', 'M'),
        ('Notificación del sistema: mensaje', 'M'), ('Notificación del sistema: llamada', 'M'), ('Aviso dentro de la app', 'M'),
        ('Instalar la app', 'M'), ('Navegador no compatible', 'E'), ('Riesgos de la beta', 'M'), ('Red de Aztec lenta', 'M'), ('Página no encontrada', 'E'), ('Navegación privada detectada', 'M'), ('Sin espacio en el dispositivo', 'M'), ('Reloj del dispositivo desajustado', 'M'),
    ]),
]


def flat():
    """Every design once, numbered 1..300, with its file when already drawn."""
    seen = set()
    out = []
    for area, items in AREAS:
        for it in items:
            key = it[0]
            fmt = it[1]
            if fmt is None:
                continue  # listed in another area
            if key in seen:
                continue
            seen.add(key)
            from_file = key if ' ' not in key and key[0].isupper() and not any(c in key for c in ':,…') and len(it) == 2 and fmt else None
            name = key
            file = None
            if len(it) == 3:
                file = it[2]
            elif from_file and key in DONE_ALL:
                file = key
                name = DONE_ALL[key]
            out.append({'area': area, 'name': name, 'fmt': fmt, 'file': file, 'done': (file in DONE_ALL) if file else False})
    for i, it in enumerate(out, 1):
        if not it['file']:
            it['file'] = f'D{i:03d}'
    return out


DONE_ALL = dict(DONE)
DONE_ALL.update({
    'Ajustes': 'Ajustes', 'AjustesCuenta': 'Cuenta y perfil', 'AjustesUsuario': 'Nombre de usuario y enlace', 'AjustesSeguridad': 'Seguridad',
    'AjustesAlmacenamiento': 'Almacenamiento y datos', 'AjustesIdioma': 'Idioma', 'AjustesChats': 'Chats y mensajes temporales',
    'AjustesBloqueados': 'Bloqueados', 'HistoriasLista': 'Historias en la lista de chats', 'HistoriaVisor': 'Ver una historia',
    'HistoriaCrear': 'Crear una historia', 'HistoriaAudiencia': 'Quién ve tu historia', 'HistoriaVistas': 'Vistas de tu historia',
    'HistoriaResponder': 'Respuesta a una historia', 'Comunidades': 'Mis comunidades', 'ComunidadCrear': 'Crear una comunidad',
    'ComunidadAjustes': 'Ajustes de la comunidad', 'ComunidadMiembros': 'Miembros y roles', 'ComunidadSolicitudes': 'Solicitudes de entrada',
    'ComunidadModeracion': 'Moderación', 'ComunidadTema': 'Mensajes de un canal', 'LlamadasHistorial': 'Historial de llamadas',
    'LlamadaEntrante': 'Llamada entrante', 'Videollamada': 'Videollamada', 'LlamadaGrupo': 'Llamada de grupo',
    'LlamadaFallida': 'Llamada que no conecta', 'LlamadasAjustes': 'Ajustes de llamadas', 'LlamadaProgramar': 'Programar una llamada',
    'Solicitudes': 'Bandeja de solicitudes', 'SolicitudDetalle': 'Detalle de una solicitud', 'SolicitudEnviar': 'Añadir un contacto',
    'ContactoQR': 'Código de contacto', 'SolicitudAceptada': 'Primer chat tras aceptar', 'SolicitudesFiltradas': 'Solicitudes filtradas',
    'Apariencia': 'Tema', 'AparienciaTexto': 'Tamaño del texto', 'AparienciaFondo': 'Fondo de los chats',
    'AparienciaDensidad': 'Burbujas y densidad', 'AparienciaIcono': 'Icono de la app', 'AparienciaOscuro': 'Tema oscuro, vista',
})

if __name__ == '__main__':
    f = flat()
    print(len(f), 'designs;', sum(1 for x in f if x['done']), 'done;', sum(1 for x in f if x['fmt'] == 'E'), 'desktop')
    import collections
    print(collections.Counter(x['area'] for x in f))
