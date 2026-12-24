# Qué países acepta el verificador, y quién lo decide

`deployments/document-roots.json` es la única lista en la que confía el servidor. Empieza vacía: así no se acepta ningún documento.

**Añadir un país**
1. Descarga una lista maestra de su editor (ICAO, o un Estado que publique la suya).
2. Consigue por otra vía la huella SHA-256 del certificado que la firma. Si sale de la misma página que la lista, no prueba nada.
3. `npx tsx scripts/document/read-master-list.ts lista.ml <huella>` enseña qué contiene. Con códigos de país al final, imprime las entradas.
4. Compara cada huella con una segunda fuente.
5. Pega la entrada en un PR, con su origen y su fecha. Una entrada mal escrita impide cargar la lista entera.

**Quitar un país** es borrar su entrada. Sus documentos dejan de aceptarse en el siguiente despliegue, los auténticos también.

**Revocar un firmante:** `{ "country": "ES", "serial": "0AB1C2", "source": "…", "added": "2026-12-24" }` en `revoked`.

**Revisión:** una vez al mes y ante cada aviso. Falta decidir quién (D4 del ADR 008). Las listas de revocación de cada país no se descargan solas.
