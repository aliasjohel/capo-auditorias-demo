# CAPO: firmas y acceso por sucursal · RC15

Proyecto exclusivo: `E:\Proyectos\capo-auditorias-demo`, Supabase `pvbrrjaceohzievqhqjp`. No se trabajó sobre Aren, Aventura de Palabras ni otras aplicaciones. Versión anterior comprobada por HTTPS y GitHub Pages: `2.0.0-rc.14`, distribución `0dccc82efbe027bf1e9a96eb4c0d0cc44e44cc89`.

## Diagnóstico y corrección de firmas

La cuenta activa de Alejandro es Auditor y conserva exactamente sus asignaciones de AMERICA y SIRIA, con permisos de auditoría e informes. Existe otra identidad anterior eliminada lógicamente con el mismo nombre: no se reactivó ni se mezclaron cuentas. En servidor se comprobó una firma guardada de su auditoría de SIRIA. Las otras dos auditorías de su cuenta activa no tenían firma en el payload remoto. No se asignó como propia una firma de otra revisión ni se reconstruyeron firmas ausentes.

La hipótesis de permisos es posible y quedó reproducida localmente: si falta `can_audit`, una firma capturada offline permanece sin enviarse. Los permisos actuales de esas dos sucursales no prueban un bloqueo del celular, cuya sucursal, fecha y cola no están disponibles. La revisión remota de funciones y políticas no encontró un bloqueo actual de escritura para sus propias auditorías de AMERICA/SIRIA.

Se corrigieron tres fallos concretos:

1. La interfaz permitía editar una auditoría propia aunque la sucursal estuviera autorizada solo para consulta. Ahora comprueba también la sucursal y `can_audit`; las nuevas visitas solo ofrecen sucursales donde puede auditar.
2. La confirmación esperaba una cola que absorbía el rechazo local por permisos y podía mostrar «Firma guardada» pese al rechazo. Ahora espera el resultado real del guardado y conserva el diálogo ante el error. La copia rechazada y sus originales siguen disponibles.
3. Un rechazo de permisos en RPC o Storage podía apartar la auditoría de la cola. Ahora las actualizaciones de auditoría se mantienen pendientes, con los mismos identificadores, revisiones, dependencias y bytes. Se reintentan cuando vuelve la autorización, sin bloquear otras operaciones válidas.

Las firmas del auditor continúan independientes por sector. La firma del encargado conserva su alcance previo de visita completa. No se modificaron las reglas de invalidación por cambios del contenido firmado, ni los dibujos, nombres o fechas existentes. Los conflictos reales no se fusionan automáticamente ni sobrescriben firmas del otro dispositivo.

También se corrigió Excel: una visita sin controles con intervención ahora incluye una fila identificada con la firma del encargado, sin crear un control ficticio. HTML, historial, PDF y Excel conservan las imágenes, nombres y fechas; los extractos por sector mantienen el alcance correspondiente.

## Recuperar pendientes del teléfono

Actualizar CAPO con conexión, conservando la instalación y los datos del navegador. No desinstalar ni borrar IndexedDB.

- En el mismo teléfono y cuenta, abrir el panel de sincronización y descargar una **copia de recuperación**.
- Si la firma sigue en la cola, usar **Reintentar sincronización**. La aplicación vuelve a comprobar los permisos de servidor. Si falta la sucursal, el administrador debe revisar y decidir la asignación; RC15 no amplía permisos por su cuenta.
- Si una versión anterior apartó la operación, entrar en **Recuperar cambios pendientes → Auditorías conservadas por permisos → Reintentar auditoría conservada**. Antes se descarga una copia del estado actual. Se reabre el espacio de trabajo para evitar que el editor anterior oculte la firma recuperada.
- Si hay cambios diferentes en el servidor, se conserva el conflicto y ambas versiones. Resolverlo requiere revisión explícita; no es necesario repetir la auditoría ni volver a dibujar una firma que siga en la cola o en recuperación.

Si la firma nunca llegó al servidor y ya no existe en el teléfono ni en una copia, RC15 no puede reconstruirla. La recuperación del incidente específico de Alejandro sigue pendiente de revisar su dispositivo o su copia, sin solicitar su contraseña.

## Gestión de usuarios y Supabase

**Acceso a todas las sucursales** habilita consulta de todas las sucursales activas y de las que se creen después. Tiene controles independientes para realizar auditorías propias y emitir informes. Con la opción desactivada se utilizan las asignaciones individuales, que se conservan al alternar el alcance. Dirección sigue sin editar; Administrador conserva sus facultades y no puede gestionar sus propios permisos desde esta pantalla.

Todos los indicadores nuevos se instalaron con valor `false`. No se activaron para Alejandro ni para otros usuarios. La migración conserva roles, estado, asignaciones y registros. El alcance general excluye sucursales inactivas, eliminadas y pruebas verificadas archivadas; no concede por sí solo acceso global a archivos históricos. Las asignaciones individuales anteriores mantienen su comportamiento histórico.

La autorización vive en la base: `branch_permission`, las políticas RLS de lectura, el RPC de guardado, Storage privado y la comprobación de informes aplican las mismas condiciones. El RPC administrativo nuevo exige administración vigente y mantiene las protecciones de identidad y baja existentes. No se concedieron escrituras directas de tablas al cliente ni ejecución anónima de los RPC nuevos. Las autorizaciones no proceden de `user_metadata`.

Los cambios de usuarios y asignaciones emiten eventos Realtime; el cliente también vuelve a consultar permisos cada 30 segundos, al reconectar y antes de sincronizar. La base los exige inmediatamente en cada operación. Offline solo se dispone de la autorización previamente comprobada durante un máximo de ocho horas; no es posible recibir una revocación estando desconectado. El servidor vuelve a validarla al reconectar.

Migración registrada: `20261230002917_capo_branch_scope`. Función `capo-admin`, versión 12, activa y con `verify_jwt=true`. Las llamadas antiguas al RPC administrativo siguen siendo compatibles. No se cambió el acceso temporal, no se crearon usuarios ni se habilitó el aprovisionamiento de pruebas.

## Respaldos y conservación

Respaldos cifrados con DPAPI, fuera de Git, en `%LOCALAPPDATA%\CAPO-Codex`: código anterior, tablas públicas y privadas de CAPO, funciones, políticas, metadatos Auth, operaciones, historial y referencias de Storage. Se comprobó el descifrado íntegro de la copia. Los 34 originales accesibles de auditorías vigentes se descargaron y verificaron por SHA-256.

Limitación del respaldo de originales: 27 objetos pertenecen a auditorías previamente archivadas y RLS impide descargarlos; 21 tienen procedencia de prueba verificada y otros 6 se conservaron sin clasificarlos como pruebas. Sus metadatos y payloads están respaldados, pero esos 27 bytes originales no están incluidos en la copia descargada. El acceso administrativo disponible rechazó la lectura de claves de servidor (403); no se ampliaron permisos ni se cambiaron políticas para obtenerlos. Los 61 objetos siguen en Storage, sin sobrescribirlos ni eliminarlos.

La migración se ejecutó dentro de una transacción con guarda del ref y comparación anterior/posterior de las tablas de negocio y los objetos de Storage. Se verificaron también después de desplegar: 170 registros, 26 membresías, 38 asignaciones y 61 objetos conservados; operaciones e historial sin modificaciones. Los indicadores globales permanecen en cero para todas las cuentas.

## Pruebas y límites

- 125 pruebas de lógica y PostgreSQL local aprobadas: roles, RLS, alcance global, sucursales futuras, restricciones de escritura y autoría, Storage, informes, revocación, firmas por sector y exportaciones.
- 69 escenarios únicos de navegador multiusuario validados entre la suite completa y los recorridos adicionales. Se comprobó firma offline, permiso retirado/restablecido, recarga, consulta desde otra cuenta, falso éxito local, recuperación sin redibujar, conflictos y diseños móviles/escritorio. Una medición de diseño se interrumpió por una recarga del servidor de desarrollo durante la edición; su repetición aislada pasó. El recorrido final de firmas y recuperación pasó sus 15 casos.
- 34 pruebas de regresión de la compilación local aprobadas, incluidos PDF, Excel, evidencias, actualizaciones e IndexedDB.
- Las pruebas de escritura usaron PGlite, IndexedDB simulado y tráfico interceptado. En CAPO real se hicieron lecturas y comprobaciones de metadatos y predicados de autorización, sin crear datos ficticios ni cambiar cuentas para probar el permiso global. No se verificó aún el incidente concreto en el Android físico de Alejandro.

Los asesores de Supabase no detectaron un aviso nuevo de seguridad. Permanecen avisos anteriores: tablas deliberadamente cerradas con RLS sin políticas de cliente, protección de contraseñas filtradas desactivada y recomendaciones informativas de índices. No se contrató ningún servicio. Referencias: [RLS y grants](https://supabase.com/docs/guides/database/postgres/row-level-security), [avisos de contraseñas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), [asesor de RLS sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

WebAuthn: [evaluación separada](BIOMETRIA-EVALUACION-RC15.md). Sin activarlo ni almacenar biometría. El responsable necesita una identidad verificada y una credencial propia; usar la del auditor en un celular compartido no identifica al responsable.

## Publicación

RC15 publicada en [el mismo enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/), commit de distribución `e14048e0e9d4a513b56b20a19f6f9902caaf65d6`. GitHub Pages confirma `built` y HTTPS obligatorio. Los 29 archivos públicos coinciden por SHA-256 con la compilación. Conserva manifiesto, id, scope, start_url e iconos por bytes, y las bases y sesiones existentes. La marca técnica continúa `definitive=false`.

La aplicación publicada pasó los recorridos a 393 y 1280 píxeles: inicio, navegación, historial y firma guardada, informes, catálogos, Gestión de usuarios, recuperación/cuenta y presentación móvil sin desbordamiento de página. Se abrió la edición de Alejandro para comprobar que el acceso global sigue desactivado y que conserva dos asignaciones; se canceló sin guardar. Todas las escrituras de negocio se bloquearon en estos recorridos. La aceptación en el celular físico y la recuperación de su cola real siguen pendientes; no es necesario reinstalar CAPO.
