# CAPO 2.0: instalación manual supervisada

Preparado el 12/12/2026, rama `develop/v2-multiusuario`. Exclusivamente **CAPO auditorios**, organización indicada por el usuario **Alejandro Díaz Auditorias**, proyecto **pvbrrjaceohzievqhqjp**. No ejecutado en Supabase remoto. La DEMO pública sigue en 1.3.1-demo.4. No publicar la definitiva hasta aprobar PRUEBAS-REALES.md.

Respaldo del código anterior a esta preparación: `E:\Proyectos\capo-auditorias-demo-respaldo-manual-20261212-154148`. Este respaldo no contiene una copia del servidor. Si el paso 00 descubre contenido anterior, detenerse: inventariarlo y respaldar base y archivos mediante los mecanismos autorizados antes de preparar una actualización compatible. Este paquete instala un esquema nuevo; rechaza objetos CAPO anteriores desconocidos.

## Quién realiza cada operación

| Operación | Developer | Alejandro Owner / Admin |
| --- | --- | --- |
| SQL Editor, datos y migraciones con privilegios SQL suficientes | Sí | Sí |
| Crear cuentas en Auth Users | Sí | Sí |
| Configuración Auth, SMTP y URLs de retorno | No | Sí |
| Crear secretos de Edge Functions | No | Sí |
| OAuth de administración | No | Sí |
| Transferir el proyecto fuera de la organización | No | Solo Owner |

Referencia: [permisos oficiales](https://supabase.com/docs/guides/platform/access-control). El rol Developer del panel y el rol SQL son distintos. El paso 00 comprueba permisos efectivos; si el panel bloquea una operación de Storage/Functions, la realiza Alejandro en CAPO, sin promover tu cuenta. Un error de propiedad SQL requiere revisar el objeto y el mecanismo soportado; no elevar roles ni alterar propietarios para evitarlo.

## Orden de ejecución

1. Abrir [SQL Editor de CAPO](https://supabase.com/dashboard/project/pvbrrjaceohzievqhqjp/sql/new). Verificar cabecera **CAPO auditorios** y organización. Ejecutar **00_preflight_solo_lectura.sql**, completo. Compartir únicamente metadatos/resultados de permisos; nunca claves, tokens, contraseñas ni datos de auditorías. Si hay objetos CAPO anteriores, políticas CAPO previas o bucket con archivos, detenerse y revisar. Un registro de instalación conocido de este mismo paquete permite continuar un intento interrumpido.
2. Alejandro prepara la configuración de Auth descrita en CONFIGURACION.md antes de habilitar usuarios. OAuth no es requisito para esta ruta manual. Tu rol Developer permanece igual.
3. Abrir **01_esquema.sql**. Sustituir SOLO `PEGAR_URL_ACTUAL_DEL_SQL_EDITOR` por la URL actual visible, sin parámetros. Ejecutar TODO el archivo, incluidos BEGIN y COMMIT. Ejecutar **01_verificar_solo_lectura.sql**: cinco tablas con RLS, cero registros de negocio y paso 01 registrado.
4. Ejecutar **02_seguridad_rpc.sql**, rellenando la misma confirmación de URL; luego **02_verificar_solo_lectura.sql**. Esperado: nueve funciones privadas y cinco públicas; `anon_execute=false` y `authenticated_execute=false` en todas. Durante esta etapa todavía no se habilitan RPC al cliente.
5. En **Storage → Buckets**, crear mediante el panel el bucket **capo-evidence**, **Private**, límite EXACTO **20971520 bytes (20 MiB)**. MIME permitidos: `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm`, `video/quicktime`, `video/3gpp`, `video/ogg`. No agregar una política pública automática. Si la interfaz expresa MB, comprobar el valor exacto con 03_verificar y corregir antes de continuar. No insertar ni modificar filas de `storage.buckets`/`storage.objects` desde SQL: [metadatos administrados por Storage](https://supabase.com/docs/guides/storage/schema/design).
6. Ejecutar **03_politicas_storage.sql** y **03_verificar_solo_lectura.sql**. Esperado: bucket privado con esos límites, políticas CAPO SELECT/INSERT únicamente. Un bucket incorrecto provoca rollback de la fase 03. Revisar también que no haya políticas ajenas permisivas sobre este bucket: las políticas permisivas se suman.
7. Ejecutar **04_permisos_realtime.sql** y **04_verificar_solo_lectura.sql**. Esperado: RLS=true en cinco tablas, `anon_execute=false`, RPC/helpers autenticados habilitados; `capo_records` en `supabase_realtime`; última fila: `anon_select=false`, `authenticated_select=true`, `authenticated_insert=false`, `puede_autopromoverse=false`, `puede_ver_registro_privado=false`. No publicar el esquema privado `capo_private` en Data API; `public` debe estar expuesto. El cliente observa registros y luego reconcilia todo el conjunto autorizado. La [publicación Realtime](https://supabase.com/docs/guides/realtime/postgres-changes) respeta RLS y SELECT.
8. Crear en **Authentication → Users** la cuenta de Alejandro mediante la interfaz oficial, verificar su identidad y correo. Completar su confirmación/invitación; para un ensayo se admite una cuenta de prueba creada con contraseña en el panel y confirmada explícitamente por el operador. Nunca escribir `auth.users` ni contraseñas por SQL. En **05_primer_administrador.sql**, completar localmente UUID, correo y URL. Ejecutar, luego **05_verificar_solo_lectura.sql**: exactamente un admin activo. El script rechaza cuentas inexistentes, no confirmadas, anónimas, eliminadas, bloqueadas y otro admin previo. UUID/correo son parámetros de bootstrap, no credenciales. No reutilizarlo para promover colaboradores.
9. Desplegar manualmente la función según CONFIGURACION.md. Iniciar la candidata local con la clave publicable del proyecto. Entrar como Alejandro. Crear únicamente sucursales/controles sintéticos autorizados para aceptación y colaboradores de prueba desde CAPO. Verificar roles y sucursales antes de usar datos reales. La instalación SQL no precarga sucursales, controles ni auditorías.
10. Ejecutar opcionalmente **06_verificar_sesion_rls_rollback.sql** para cada perfil y una cuenta Auth sin membresía, después de iniciar sesión con esas cuentas. Completar localmente URL y UUID; el script es de solo lectura y termina en ROLLBACK. Completar PRUEBAS-REALES.md y registrar resultados. Un SELECT desde SQL Editor con rol privilegiado no demuestra aislamiento RLS: las pruebas deben incluir sesiones reales. No publicar la definitiva por haber aprobado solamente las consultas de inventario.

## Seguridad implementada

Roles de aplicación en `capo_members`: **admin** administra catálogo, usuarios y todo CAPO; **auditor** edita sus propias auditorías en sucursales concedidas con `can_audit`; **direction** consulta, sin escritura. `can_report` controla la emisión desde CAPO por sucursal. Poder leer información permite conservarla externamente; la bandera de informes no es un mecanismo anticopia. Los permisos no dependen del nombre de la organización ni de `user_metadata`.

No hay INSERT/UPDATE/DELETE directo del cliente sobre las tablas. Las RPC validan usuario activo, sesión actual, rol, sucursal, autor, revisión y recibo idempotente. Un mismo identificador de operación con otro contenido se rechaza; un recibo anterior no permite recuperar datos después de perder permisos. Storage conserva originales por auditoría/huella, solo lectura y carga autorizadas: sin sobrescritura ni eliminación desde el cliente. Fotos, videos y firmas usan acceso privado. El límite temporal de video se valida por metadatos declarados; no se ha implementado inspección/transcodificación de contenido en servidor.

Cada fase es una transacción con timeout, bloqueo de instalación y registro privado de versión/huella. Reejecutar el mismo archivo es seguro; otro contenido registrado exige una migración posterior revisada. El hash de fase identifica la plantilla, no las sustituciones locales de URL/UUID/correo. No editar el cuerpo SQL ni sus hashes. Conservar la copia exacta ejecutada y su salida en un lugar privado. `manifest.json` permite comprobar los originales mediante SHA-256; `node scripts/prepare-manual.mjs --check` verifica reproducibilidad local, sin red.

La confirmación `dashboard_url` exige comprobación humana. PostgreSQL alojado no garantiza exponer el project_ref: pegar una URL correcta en un editor equivocado no prueba identidad del servidor. Verificar pestaña y cabecera antes de CADA Run. Si el servidor expone `supabase.project_ref`, también se compara. No seleccionar otra conexión ni otro proyecto para resolver un error.

## Si falla un paso

1. Detenerse y conservar mensaje, código SQLSTATE, nombre de archivo y fase. Si la sesión queda en transacción abortada, ejecutar `ROLLBACK;` en esa sesión. No deshace fases ya confirmadas; deshace solo la fase incompleta.
2. Consultar el último `NN_verificar_solo_lectura.sql` exitoso. `install_steps` registra únicamente fases terminadas. Corregir la causa externa (bucket, permiso, sesión, valor de plantilla), reejecutar el mismo archivo completo y repetir su verificación. No avanzar tras un resultado inesperado.
3. Ante `42501`, pedir a Alejandro la operación puntual bloqueada. Ante objetos previos o huella distinta, no ejecutar DROP, CASCADE, TRUNCATE, desactivar RLS ni modificar el registro para forzar el avance. Preparar una corrección hacia adelante tras inspección.
4. Si ya se habilitó el acceso y hay un incidente, ejecutar **recuperacion/90_bloquear_acceso_conservar_datos.sql** con la confirmación de URL. Revoca acceso CAPO del cliente y RPC sin borrar negocio, Auth, archivos ni IndexedDB. No cambia recursos ajenos. Conserva las colas locales y exportaciones de recuperación; evitar nuevos envíos.
5. El bloqueo no puede retirar descargas previas ni enlaces firmados aún vigentes; el bucket debe permanecer privado. Si accidentalmente fue público, volverlo privado inmediatamente desde Storage. Revisar URLs firmadas expuestas y sesiones afectadas con Alejandro. La candidata descarga con sesión y no genera enlaces públicos de evidencia.
6. Reparar la causa y repetir las verificaciones de seguridad. Solo entonces ejecutar **recuperacion/91_reabrir_tras_revision.sql**. Rechaza RLS desactivado o bucket incorrecto. Repetir 04 y las pruebas reales. Si una fase posterior al 04 falló, no se necesita borrar las anteriores.

Este procedimiento conserva datos y cierra acceso; no es una restauración de base. Antes de trabajo real, generar una exportación independiente protegida de registros y originales, comprobar que pueda restaurarse en aceptación y conservar varias generaciones. No depender de que el plan incluya backups ni contratar PITR. Las copias de base no sustituyen las de archivos. Las cuentas/permisos se revisan manualmente al restaurar; nunca recuperarlos desde un archivo no confiable.

## Transferencia futura

La configuración apunta al project_ref y a UUID de usuarios/sucursales, sin organización fijada. Transferir **el mismo proyecto**, no recrearlo. [Supabase conserva ref, URL, claves, base, Auth, Storage, funciones y Realtime](https://supabase.com/docs/guides/platform/project-transfer/what-changes). El Owner realiza la transferencia y revisa acceso al panel, OAuth y límites del plan en destino. Repetir autenticación, permisos, carga/descarga y sincronización antes/después. No cambia la clave de sesión ni el nombre de IndexedDB de CAPO. Ver también `docs/TRANSFERENCIA-CAPO.md`.
