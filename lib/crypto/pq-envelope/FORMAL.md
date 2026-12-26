# La capa post-cuántica, comprobada con Tamarin

`pq-session.spthy` es un modelo de la sesión de `session.ts` (versión 2) y de los sobres de `envelope.ts`. Tamarin busca, entre todas las formas de jugar que tiene un atacante, una que rompa cada propiedad. Si no la hay, la propiedad queda demostrada **para el modelo**.

No es una auditoría, y no dice nada del código que no esté en el modelo: eso lo prueban `test/unit/crypto/pq-session-*.test.ts`.

## Qué se le da al atacante

- Todo lo que viaja por la red, aunque MLS lo cifre: aquí no se fía de MLS para esconder nada.
- MLS solo sirve para una cosa: decir quién escribió cada mensaje. Un atacante no puede escribir como una persona honrada, y escribe lo que quiera como una persona mala.
- Puede volver mala a cualquiera, cuando quiera.
- Puede romper X25519 (un ordenador cuántico), ML-KEM, o los dos.
- Puede copiar un aparato que lee (su semilla) o el que escribe (el eslabón de la cadena en ese momento).

Quien lee abre con funciones (`adec`, `xdec`, `sdec`) y comprueba con igualdades: el modelo no adivina la forma de nada cifrado, y Tamarin no necesita lemas de «fuentes».

## Dónde está (26 de diciembre de 2026)

| Lema | Qué dice | Estado |
|---|---|---|
| `works` | Se puede usar: alguien lee dos mensajes seguidos, sin nadie malo y sin nada roto | **Demostrado** (8 pasos, 3 s) |
| `who_wrote_it` | Lo que se lee lo escribió un aparato de quien aparece como autor, salvo que esa persona sea mala | **Demostrado** (4 pasos) |
| `all_read_the_same` | El mismo sobre se lee igual en todos los aparatos, o no se lee: también si lo escribió alguien malo | **Demostrado** (2 pasos) |
| `the_secret_of_a_session` | El secreto de una sesión solo se sabe si caen **X25519 y ML-KEM a la vez**, si se copia un aparato al que iba, o si una de las personas a las que iba es mala | Sin terminar: más de 10 minutos y 6 GB, también con un solo destinatario |
| `a_link_is_secret` | Lo mismo para cada eslabón de la cadena, y además si se copió el aparato que escribe en ese eslabón o antes | Sin terminar |
| `a_text_is_secret` | Lo mismo para cada texto | Sin terminar |
| `a_quantum_computer_alone_gives_nothing` | Con X25519 roto y ML-KEM entero, nada | Sin terminar |
| `limit_a_copied_reader_opens_what_is_old` | Un límite, que Tamarin tiene que encontrar: con una copia de un aparato que leía, se abre lo que ya leyó (ADR 011) | Sin terminar |
| `limit_both_falling_opens_it` | Otro: si caen las dos, lo grabado se lee | Sin terminar |

Una primera versión del modelo, que reconocía la forma de lo cifrado, dio todas por demostradas en seis minutos. **No cuentan**: el lema de fuentes que Tamarin escribió solo para ella (`AUTO_typing`) resultó falso, y sin él lo demás no se sostiene.

Lo siguiente: escribir a mano el lema de fuentes de la versión primera, o un oráculo para la de ahora, y pasar las de secreto en una máquina con más memoria.

## Lo que el modelo deja fuera

- El tiempo: las rotaciones de cada semana, la caducidad de las claves y las semillas que se guardan unos días.
- Más de dos aparatos por sesión, y más de una sesión por persona a la vez.
- Mensajes fuera de orden o que faltan (las claves saltadas): aquí se leen en orden.
- Borrar mensajes, y dos páginas del mismo navegador.
- AES-GCM, SHA-256, HKDF y SHAKE se toman como perfectos, y X-Wing como ML-KEM y X25519 unidos por un hash.

## Cómo repetirlo

Tamarin 1.10.0 (`tamarin-prover-1.10.0-linux64-ubuntu.tar.gz` de su página de GitHub, SHA-256 `538fe055b65f419aac4710015948f0e6a2253d2f61958c136e2d2bd67981028c`) y Maude 3.5 (`Maude-3.5-linux-x86_64.zip`, SHA-256 `e74cb8cf91b2d8b45440b54ef037180b581279358facf49f656e5b126eb7d1d3`):

```
tamarin-prover lib/crypto/pq-envelope/pq-session.spthy --derivcheck-timeout=0 --prove=works --prove=who_wrote_it --prove=all_read_the_same
```

Si se cambia el formato de `session.ts` o de `envelope.ts`, se cambia el modelo en el mismo PR: `test/unit/crypto/pq-formal-model.test.ts` lo recuerda.
