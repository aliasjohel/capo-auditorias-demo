# CAPO Auditorías 2.0 — integrada con Supabase, aceptación pendiente

**RC14, 14/12/2026:** [Nombre público CAPO Auditorías en la aplicación, instalación e informes](NOMBRE-PUBLICO-RC14.md). Sin «Demo» ni canal técnico en el nombre visible. Versión y condición de candidata conservadas como metadatos internos; enlace, identidad instalada, iconos y datos sin cambios.

**RC13, 14/12/2026:** [Leyendas simples en firmas, historial, informes, impresión, PDF y Excel](LEYENDAS-FIRMAS-RC13.md). Aclaración sobre Firma electrónica centralizada en Información sobre firmas. Cambio de presentación, sin alterar firmas existentes, seguridad o sincronización.

**RC12, 14/12/2026:** [Diagnóstico del archivo de recuperación y resolución segura de la eliminación pendiente](INCIDENTE-SIRIA-RC12.md). Conflicto real: la cuenta Administrador tenía una solicitud de eliminar el borrador en revisión 1, mientras otra cuenta completó la auditoría en revisión 52. Recuperación comprobada localmente con sus 12 fotos y firma; elegir la versión compartida cancela esa solicitud sin escribir en el servidor. La pantalla identifica claramente las eliminaciones y guarda una copia reciente antes de resolver.

**RC11, 14/12/2026:** [Recibos tardíos, coordinación entre ventanas, recuperación conservadora y pruebas de firmas con mouse](SINCRONIZACION-RC11.md). Al publicarse estaba pendiente recibir la copia local; el diagnóstico posterior figura en RC12. No se sobrescribieron registros ni se repitieron migraciones.

**RC10:** [Corrección de las causas de desbordamiento móvil y separación de pruebas/historial real en vistas, filtros e informes](MOVIL-Y-ARCHIVOS-RC10.md). Mantiene los originales y el checklist oficial. Agrega un alcance explícito para sucursales reales archivadas; los identificadores ficticios verificados quedan excluidos de las vistas habituales incluso con ese alcance.

**RC9, 13/12/2026:** [Catálogos con baja lógica, búsqueda y estados; navegación móvil después de rechazos](CATALOGOS-Y-NAVEGACION-RC9.md). Se retiraron 18 elementos y se archivaron 12 auditorías sintéticas verificadas, conservando los 104 controles oficiales y toda la información histórica. Publicada y comprobada con Supabase real en PC y móvil emulado; pendiente aceptación de RC9 en Android físico.

**RC8, 13/12/2026:** [Eliminación lógica del personal, búsqueda, estados y retirada segura de cuentas de prueba](GESTION-PERSONAL-RC8.md). Publicada y verificada con Supabase real en PC y móvil emulado. Inicio de sesión y restablecimiento en Android físico confirmados por el usuario; queda probar allí los nuevos controles de personal. Se conservan cuentas manuales, acceso administrativo e historial.

**RC7, 13/12/2026:** [Comparación con 1.3, firmas del auditor por sector, Resolución sin lista repetida y gestión de acceso sin SMTP](REVISION-FUNCIONAL-RC7.md). Conserva la firma previa del encargado; agrega acciones visibles de personal y estado atómico sin sobrescribir permisos.

**RC6, 13/12/2026:** [Restablecer contraseña visible en PC y celular, mensajes de acceso y ciclo real de recuperación sin SMTP](RESTABLECER-ACCESO-RC6.md). Conserva usuarios, permisos, auditorías y evidencias; temporal válida por 24 horas y mínimo personal de seis caracteres.

**RC5, 13/12/2026:** [Contraseña personal desde seis caracteres, sin composición obligatoria](CONTRASENAS-RC5.md). Sustituye el mínimo de doce indicado en los informes anteriores; mantiene el cambio temporal obligatorio y los límites de intentos.

**RC4, 13/12/2026:** [Mi cuenta para todos los roles, cierre seguro y cambio de usuario móvil](MI-CUENTA-RC4.md). Publicada en el mismo HTTPS; cambio de contraseña propio verificado con Supabase. Android físico sigue pendiente.

**RC3, 13/12/2026:** [Gestión de usuarios visible, altas manuales, contraseñas temporales y pruebas](GESTION-USUARIOS-RC3.md). Mismo enlace HTTPS; correo SMTP sigue pendiente, sin bloquear la administración manual.

**RC2, 13/12/2026:** [corrección de firma/finalización y comparación funcional con 1.3](COMPARACION-1.3-Y-CORRECCION-RC2.md). Se conserva el mismo enlace HTTPS y las bases/colas existentes.

**Actualización 13/12/2026:** [candidata HTTPS publicada, configuración Auth aplicada, acceso privado y resultados actuales](CANDIDATA-HTTPS-20261213.md). PAT v2 verificado y activo; altas públicas cerradas. Correo pendiente de SMTP por decisión del usuario. Este informe sustituye los bloqueos históricos descritos abajo; Android físico y aceptación definitiva siguen pendientes.

Estado al 12/12/2026 (Buenos Aires). Rama `develop/v2-multiusuario`.

Actualización para la presentación del lunes: [permisos Administrator/PAT, dependencias y plan Android físico](PRESENTACION-LUNES-20261214.md). Los cinco avisos moderados fueron corregidos con `glob 14.0.6`: `npm audit` informa cero vulnerabilidades conocidas. La candidata tiene metadatos propios y prepara el shell offline antes del primer login, conservando ID e iconos. Administrator todavía no fue asignado ni se cambiaron scopes.

La candidata funciona contra **CAPO auditorias**, `pvbrrjaceohzievqhqjp`. Se habilitó únicamente `supabase-capo` en desarrollo, con el PAT existente cifrado mediante DPAPI. Se aplicaron 02, 03, 04 y una revisión de seguridad; 01 conserva su huella y fecha originales. Aren y sus conexiones permanecen intactos.

El [informe de resultados, pruebas y bloqueos](RESULTADOS-V2-ACEPTACION-20261212.md) sustituye los estados históricos de conexión pendiente y pruebas únicamente simuladas de los documentos anteriores.

- Cinco tablas con RLS y sin escritura directa para clientes; RPC con sesión vigente, roles, sucursales, revisiones e idempotencia.
- Auth real con cinco identidades sintéticas; perfiles Administrador, Auditor, Dirección y una cuenta sin membresía.
- Realtime y sincronización reales; originales privados de fotos, videos y firmas.
- Dos contextos Edge independientes sincronizan; recarga offline conserva sesión, cola y originales en IndexedDB nativo. Recuperación exportada y restaurada en navegador.
- `capo-admin` desplegada con JWT, sesión, proyecto, origen y rol comprobados. Función temporal de preparación sellada, sin operaciones administrativas disponibles.
- Datos exclusivamente sintéticos, identificados como ACEPTACIÓN. No se ejecutó 05 con una identidad empresarial inventada.

La candidata compilada está disponible en esta computadora en `http://127.0.0.1:4174/` mientras permanezca iniciado el servidor local. Las credenciales de aceptación están cifradas fuera de Git. `npm run build:v2` genera `dist-v2/`; `npm run build` conserva la DEMO. El frontend usa únicamente la clave publicable.

**No se publicó la versión definitiva.** La DEMO pública sigue en `1.3.1-demo.4`. Developer obtuvo HTTP 403 al configurar Auth: faltan Owner/Admin para cerrar altas públicas y configurar URLs/correo, además de aceptación física. No se contrataron servicios.

Verificación de lectura sin modificar MCP ni repetir migraciones:

```powershell
& "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" -X utf8 'E:\Proyectos\capo-auditorias-demo\scripts\verify-capo-development.py'
```

El verificador comprueba identidad, huellas, fecha original de 01, RLS, bucket privado, Realtime y permisos directos. El asistente inicial bloquea ahora `--verify`, `--prepare` y `--configure` sobre una conexión ya habilitada en desarrollo, para evitar volver al punto inicial.

La [transferencia futura del mismo proyecto](TRANSFERENCIA-CAPO.md) sigue contemplada. Aplicación y datos locales dependen del ref; la guarda administrativa de organización debe revisarse después de una transferencia autorizada.
