# CAPO 2.0 — preparación para el lunes 14 de diciembre de 2026

Rama `develop/v2-multiusuario`. Proyecto único `pvbrrjaceohzievqhqjp`. Este documento complementa el [acta de integración real](RESULTADOS-V2-ACEPTACION-20261212.md). No habilita publicación definitiva, eliminación de datos, cambios de rol o contratación de servicios.

## Administrator y PAT

**Sí, Administrator elimina la limitación de rol para configurar Auth.** La matriz oficial permite a Admin actualizar Auth/SMTP/ajustes avanzados, proveedores, plantillas y URLs; Developer no puede. También permite administrar secretos de funciones. No hace falta Owner para ese mantenimiento cotidiano. La transferencia del proyecto y cambios exclusivos de propiedad siguen requiriendo Owner. [Permisos oficiales](https://supabase.com/docs/guides/platform/access-control).

Alejandro puede cambiar la membresía existente a Administrator desde los miembros de **su** organización. No se ejecutó ese cambio. En el plan gratuito el rol es de organización: alcanza todos sus proyectos actuales y futuros, no únicamente CAPO. Los roles de membresía por proyecto requieren Team/Enterprise; no se propone contratar ese plan. El PAT y MCP exclusivos de CAPO siguen siendo una restricción independiente, aunque la cuenta humana tenga un rol más amplio. La organización de Aren y sus conexiones no deben seleccionarse ni modificarse.

El **PAT existente no necesita reemplazarse únicamente por cambiar de rol**: sigue ligado a su titular, caducidad y proyectos/permisos concedidos. El acceso efectivo es la intersección entre el rol actual y el alcance del token. El cambio de rol no agrega scopes al PAT. [PAT y permisos](https://supabase.com/docs/guides/platform/personal-access-tokens).

Para `PATCH /v1/projects/pvbrrjaceohzievqhqjp/config/auth`, Supabase exige simultáneamente **Auth config — Read and write** y **Project settings — Read and write**. No requiere permisos globales de cuenta/organización, billing, claves secretas ni otros proyectos. Los permisos de Database/Migrations/Edge Functions/Storage no sustituyen esos dos scopes.

El PAT real ya demostró acceso suficiente para las tareas de desarrollo realizadas. Sus scopes completos no se guardaron en la configuración local; no se solicitó una API de cuenta para inventariarlos. **No puede confirmarse todavía que esos dos permisos estén concedidos**. No generar otro PAT preventivamente: después del cambio de rol se reutilizará el cifrado existente, se comprobará CAPO y se intentará solamente el ajuste Auth necesario. Si devuelve 403, revisar en la ficha de CAPO-desarrollo esos dos scopes; si la interfaz no permite ampliarlos, emitir un reemplazo igualmente exclusivo, introducirlo por el asistente privado y revocar el anterior una vez verificado. Nunca pegarlo en chat ni añadir acceso global. La rotación en modo desarrollo debe preservar configuración y fases; el asistente inicial bloquea actualmente ese modo para no reiniciar la incorporación.

Administrator no configura automáticamente un remitente SMTP ni habilita funciones de pago. El correo requiere un remitente ya autorizado y disponible sin contratar servicios; la protección de contraseñas filtradas de Pro permanece fuera del alcance. No se promete eliminar toda intervención futura del propietario: titularidad/transferencias y autorizaciones empresariales siguen siendo su responsabilidad.

## Dependencias revisadas y corregidas

Los cinco avisos eran la propagación de una sola vulnerabilidad de `glob` por `archiver-utils → archiver/zip-stream → exceljs`. El problema afecta exclusiones absolutas cuando `cwd`/`root` contienen llaves. [Advisory y versión corregida 14.0.6](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).

Se fijó `glob` a **14.0.6** mediante override y lockfile, sin degradar ExcelJS ni cambiar la API de archiver. Se conservaron `unzipper 0.12.5` y los iconos. La prueba nueva cubre ambos consumidores de archiver-utils, exclusiones absolutas en una carpeta con llaves, exclusión explícita, ZIP sin el archivo excluido y Excel en streaming con lectura posterior y caracteres españoles. El frontend continúa usando ExcelJS en memoria; el usuario final no necesita Node.

`npm audit`: **0 vulnerabilidades conocidas**. No es una certificación absoluta de seguridad. Se actualizaron los metadatos de la candidata para que Android no muestre la descripción incorrecta de DEMO sin sincronización. ID, inicio, alcance, colores y rutas/bytes del icono definitivo permanecen iguales; la fuente y publicación de la DEMO no se alteraron.

Se detectó y corrigió que el service worker se registraba solamente después de completar el acceso. La candidata ahora prepara el shell antes del primer login; no cachea respuestas de Auth/Supabase, no activa actualizaciones pendientes automáticamente ni modifica bases locales. El control de guardado y aviso de actualización del espacio autenticado se conserva.

Validación de esta etapa: **69/69 unitarias/SQL**, **34/34 regresión**, **2/2 acceso v2 simulado**, ambas compilaciones y **6/6 comprobaciones Chrome** de título, identidad, criterios de instalación, iconos, recarga de acceso offline y contexto seguro. El test de instalación usa un perfil persistente temporal de Chrome, separado del perfil personal; no realiza login ni peticiones remotas. No equivale a Android físico. Verificador remoto de lectura aprobado: CAPO, 01 intacto, fases 02–04/revisión, cinco tablas RLS, bucket privado, Realtime y sin escritura directa de clientes. No se ejecutó ninguna migración nueva.

Tras adelantar el registro del service worker, se repitieron y aprobaron **10/10 pruebas reales con dos contextos Edge**: acceso, evidencias originales, edición compartida, cola nativa IndexedDB, recarga offline, reconexión sin duplicados y permisos de Dirección. Se usó exclusivamente el lote sintético y se verificó CAPO antes de cada modificación de prueba. [Resumen sanitizado de la etapa](preparacion-lunes-resultados.json).

## Separación de datos

- Aceptación usa solamente las cinco identidades `@example.test` del lote `7b7b2f8ad481` y registros marcados ACEPTACIÓN. Sus contraseñas permanecen cifradas localmente, fuera de Git. No usar la cuenta personal del cliente ni fotos de personas/documentos/locales reales.
- Para Android usar Auditor A; para la computadora usar Administrador o Dirección del mismo lote. Un auditor diferente puede validar aislamiento de sucursal. Nunca introducir claves de Supabase en la PWA.
- La base local v2 depende de proyecto y UUID. La base DEMO no se abre ni importa automáticamente. No seleccionar la migración de respaldos empresariales durante la presentación.
- Todavía no existen cuentas/datos empresariales definitivos. No mezclar este lote con ellos ni tratar una sucursal de aceptación como real. Antes de incorporar información empresarial debe revisarse el tratamiento del lote y autorizar su limpieza. No se borró ni migró nada de forma destructiva.

## Android físico — procedimiento preparado

**Estado: pendiente de teléfono real.** No se encontró `adb` en PATH ni en las ubicaciones estándar revisadas; eso no demuestra ausencia de un teléfono. No se instaló software ni se habilitó depuración en dispositivos ajenos. La emulación previa no cuenta como aceptación física.

Para comenzar sin publicar ni abrir puertos de red, usar el reenvío USB oficial de Chrome:

1. En esta PC iniciar la candidata compilada: `& 'E:\Proyectos\capo-auditorias-demo\node_modules\.bin\vite.cmd' preview --outDir dist-v2 --host 127.0.0.1 --port 4174 --strictPort`. Si ya está activa en ese puerto, usarla; no iniciar otra. No exponer Vite en `0.0.0.0` ni desactivar antivirus/firewall.
2. En un Android de prueba, actualizar Chrome por el canal habitual; anotar modelo, versión Android, Chrome y espacio libre. Activar depuración USB y autorizar **esta PC** requiere intervención física del dueño del teléfono.
3. Conectar por USB; abrir `chrome://inspect/#devices` en Chrome Windows, activar descubrimiento USB y configurar reenvío **4174 → localhost:4174**. En Chrome Android abrir `http://localhost:4174/`. La PC sirve los archivos; el Android accede a Supabase con su conexión normal. [Guía oficial de Chrome](https://developer.chrome.com/docs/devtools/remote-debugging/local-server).
4. En el inspector de esa pestaña comprobar `window.isSecureContext === true`, service worker activo y manifest de **CAPO Auditorías 2.0 · Aceptación**. Entrar con la cuenta sintética asignada. No hacer capturas de contraseñas ni exportar HAR con Authorization.
5. El origen localhost del teléfono es distinto del sitio público DEMO: no se reutilizan sus datos ni su instalación. No cambiar entre `localhost` y `127.0.0.1` durante una prueba, porque son orígenes distintos. El flujo de correo debe probarse después con la URL aprobada correspondiente.

USB permite probar la aplicación en hardware real. La instalación final WebAPK y las actualizaciones de icono deben repetirse con una **candidata HTTPS separada**, una vez resuelta Auth y aprobado su destino. No dar por probada la instalación pública usando solo localhost. No se publica la definitiva como atajo. No usar flags de Chrome que desactiven seguridad.

| ID | Prueba física | Resultado exigido | Estado |
| --- | --- | --- | --- |
| A01 | Login correcto/incorrecto y recarga | Sesión válida; error claro sin revelar detalles sensibles | Pendiente |
| A02 | Auditor edita; PC observa | Cambio visible en ambas cuentas y cola vacía sin duplicados | Pendiente |
| A03 | Dos cuentas modifican la misma revisión | Conflicto explícito, ambas versiones recuperables | Pendiente |
| A04 | Foto, video de galería y video de cámara | Reproducción, nombre/duración/tamaño y originales conservados | Pendiente |
| A05 | Video >30 s y >20 MB | Rechazo explicado, borrador existente intacto | Pendiente |
| A06 | Quitar un video antes de finalizar; guardar otro | Eliminación de la selección correcta; persistencia del conservado | Pendiente |
| A07 | Modo avión **y desconectar USB**; cerrar/reabrir | Shell, sesión permitida, borrador, fotos/video disponibles sin servidor local | Pendiente |
| A08 | Editar offline y restablecer USB/internet | Pendiente persiste; envío único y visibilidad en PC | Pendiente |
| A09 | Firma táctil y finalizar; historial | Firma/evidencias intactas y control incluido en informes | Pendiente |
| A10 | PDF, Excel, descarga/compartir video | Sin URL de GitHub ni enlaces locales; original reproducible en destino | Pendiente |
| A11 | Exportar/restaurar recuperación de prueba | Hash/originales válidos, sin contraseñas/sesiones ni permisos nuevos | Pendiente |
| A12 | Dirección y sucursal ajena | Sin edición/administración; datos/evidencias ajenos no accesibles | Pendiente |
| A13 | Desactivar y reactivar cuenta sintética online | JWT abierto deja de acceder; pendientes locales no se borran | Pendiente |
| A14 | Instalar desde HTTPS y abrir desde icono | Icono definitivo, nombre correcto, standalone y sin pérdida de datos | Pendiente HTTPS |
| A15 | Actualización controlada y «Más tarde» | Borrador/cola/UUID/originales se conservan; icono según Chrome/Android | Pendiente HTTPS |
| A16 | Invitación/recuperación/expiración | Correo aprobado, retorno exacto, contraseña y sesión válidas | Pendiente Auth/correo |

Registrar por prueba: fecha/hora, cuentas por etiqueta, modelo/Chrome, tiempo observado, aprobado/fallido, y captura sin información personal. No registrar contraseñas, tokens ni IDs de hardware. Al terminar, cerrar sesiones de prueba y desactivar depuración/reenvío; no desinstalar CAPO ni borrar IndexedDB para resolver errores. Offline no permite conocer inmediatamente una revocación remota: comprobar el rechazo al reconectar.

## Comprobación previa a presentar

- [x] Identidad CAPO verificada; 01 intacto, 02–04 y revisión presentes; `scripts/verify-capo-development.py` aprobado. Repetir lectura antes de la presentación.
- [ ] Administrator/PAT comprobados si se decide el cambio; altas públicas cerradas, anónimo deshabilitado y URLs exactas. Ningún ajuste de Aren.
- [ ] Remitente/plantillas y pruebas reales de invitación/recuperación completas; no presentar ese flujo como terminado si falta correo.
- [x] `npm audit`, unitarias, ambas compilaciones y regresión aprobados con el lockfile final. Repetir solo si cambia la candidata.
- [ ] Android físico A01–A13 y, para prometer instalación/actualización, A14–A15 completos. A16 completo si se demuestra acceso por correo.
- [ ] Dos sesiones/dispositivos listos, batería/USB/internet disponibles y respaldo independiente de aceptación guardado fuera del navegador.
- [ ] Solo etiquetas ACEPTACIÓN y evidencias ficticias; no importar checklist interno, respaldo empresarial ni datos reales.
- [ ] Ensayo de 10 minutos: acceso → edición compartida → video/firma → desconexión/reconexión → informe PDF sin URL → permisos de Dirección.
- [ ] Explicar limitaciones pendientes con claridad. Si falta HTTPS/Android/correo, mostrar únicamente lo ya verificado y conservar la DEMO publicada.
- [ ] Aprobación de aceptación antes de publicar la definitiva. No borrar el lote sintético ni mover datos a producción sin revisar y autorizar.

## Alternativa de contingencia

Si no se alcanza a completar Auth o Android, la candidata local permite mostrar la sincronización real con cuentas sintéticas desde la PC. La DEMO offline pública existente sigue disponible para mostrar el editor. Identificar ambas modalidades correctamente; no anunciar correo, instalación multiusuario física o publicación definitiva como aprobados sin pruebas.
