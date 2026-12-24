# Llamadas: decisiones que toma el operador

Del programa `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`, 5.2. Ninguna se aplica sin su respuesta: el trabajo sigue con lo que no depende de ellas. Para responder basta «D-02: sí» o «D-02: no».

| | Pregunta | Si es sí | Si es no | Recomendación | Estado |
|---|---|---|---|---|---|
| D-01 | ¿Seguir con el relé obligatorio por defecto? | Nadie ve la IP de nadie. Cada voz da un rodeo por dos relés | Menos retardo entre dos personas cercanas, y cada una ve la IP de la otra | Sí | Abierta |
| D-02 | ¿Preparar la conexión mientras suena y decir «Ringing» a quien llama? | Se oye antes al contestar. Quien llama sabe que tu app está abierta | «Calling» hasta que contesten, y uno o dos segundos más al descolgar | Sí, solo entre contactos aceptados; nunca con bloqueados ni con retenidos por G8 | Abierta |
| D-03 | ¿Ligar la llamada a la identidad XMTP desde este programa (L-15), con revisión de la auditoría? | Nadie puede contestar en nombre de otra persona | Sigue el límite escrito en `docs/CALLS.md` | Sí | Abierta |
| D-04 | ¿Quitar la nube pública de PeerJS como respaldo? | Todos se buscan en el mismo servidor. Si ese servidor cae, no hay llamadas nuevas | Dos personas pueden quedar en servidores distintos y no encontrarse (L-07), y un tercero ve la negociación | Sí, con aviso si el servidor cae | Abierta |
| D-05 | Si la identidad de quien llama no se confirma a tiempo, ¿cortar el medio? | Una llamada legítima con mala red puede no entrar | Entra con un aviso que casi nadie lee | Cortar entre versiones nuevas; avisar con las antiguas, con fecha de fin | Abierta, depende de D-03 |
| D-06 | ¿Aviso push de llamada con la app cerrada? | Suena aunque la app esté cerrada. El servidor sabe a quién llamas, dato que `/api/calls/preflight` ya recibe hoy | «No answer» aunque la persona tenga el móvil en la mano | Sí, sin nombre ni dirección en el aviso | Abierta |
| D-07 | ¿Contadores anónimos de calidad en el servidor? | Se sabe si una versión empeora las llamadas. Solo los campos de 18.2 | Solo se sabe lo que alguien cuente | Sí | Abierta |
| D-08 | ¿Qué tope mensual de gasto en TURN? | — | Sin tope, el gasto crece con el uso | Fijarlo antes de ampliar la beta (6.5) | Abierta |
