# Acta de aceptación pendiente

Proyecto pvbrrjaceohzievqhqjp. Fecha de preparación: 12/12/2026. Objetivo de presentación: lunes 14/12/2026. No marcar aprobado por pruebas simuladas o por consultas con postgres. Registrar fecha, versión/commit, navegador/dispositivo, resultado y evidencia protegida de cada caso, sin secretos.

Todas las filas siguientes están **PENDIENTES en Supabase real**. Usar cuentas y contenido ficticios identificados para aceptación; no checklist interno sin autorización. La instalación SQL queda limpia; el contenido de aceptación se crea después, de forma consciente. No borrar usuarios/archivos como una supuesta reversión automática ni reutilizar cuentas de producción para ensayos destructivos.

| Caso | Resultado requerido |
| --- | --- |
| 00 y verificaciones 01–05 | Identidad, privilegios, inventario y valores indicados en README; sin objetos ajenos modificados |
| Auth público | Registro público y anónimo rechazados por servidor, no solo ocultos en UI |
| Login | Contraseña correcta entra; errónea no; cuenta no confirmada/bloqueada sin datos; cerrar y reabrir conserva sesión válida |
| Invitación/recuperación | Correo recibido por titular autorizado, retorno a ruta completa, contraseña nueva, token expirado/usado rechazado y URL limpiada |
| Admin | Crea catálogo ficticio y concede roles/sucursales; no cambia sus permisos propios |
| Auditor A / B | Sucursales diferentes: A no lee auditorías/archivos de B ni por API; no modifica autoría, sucursal ni catálogo para ampliar acceso |
| Auditor con lectura sin can_audit | Lee su sucursal; servidor rechaza escritura aunque se fuerce petición |
| Direction | Lee solo sucursales concedidas; crear/editar/borrar y administración rechazados por servidor |
| Cuenta sin membresía / anónima | No lee datos ni objetos privados ni invoca mutaciones autorizadas |
| Informes | can_report=false impide emitir desde CAPO; true habilita solo sucursal autorizada; PDF/Excel conservan firma, fotos y referencias de video sin URL técnica |
| Dos sesiones | A guarda y B autorizada recibe; B no autorizada no recibe; Realtime reconecta y reconciliación recupera cambios perdidos |
| Conflictos | Edición concurrente conserva ambas versiones y exige resolución explícita; reintentar una operación no duplica; cambiar cuerpo con mismo opid se rechaza |
| Revocación | Desactivar o quitar sucursal impide inmediatamente nuevos accesos de datos/Storage con sesión aún abierta y reintentos antiguos; cliente conserva pendientes para recuperación |
| Storage privado | URL pública falla; usuario autorizado descarga original idéntico SHA-256; cuenta de otra sucursal no lista/descarga; no sobrescribe ni elimina por API |
| Evidencias | Foto, firma y video <=30 s /20 MiB se sincronizan y reproducen; excedidos fallan conservando original local; medir bytes, codec y duración en Android físico |
| Offline | Cortar red, editar, recargar, conservar cola y originales; volver online sincroniza sin duplicación. Sin red no se conoce revocación remota; límite de identidad offline actual: ocho horas |
| Cambio de cuenta | No mezcla IndexedDB, pendientes ni evidencias; cada cuenta recupera los suyos |
| Backup/recuperación | Exportar snapshot y originales fuera de Supabase; validar integridad/restauración y cola sin autoimportar permisos/sesiones; otra identidad rechazada |
| Emergencia | 90 bloquea acceso sin pérdida; revisión y 91 restablecen; no se alteran archivos, usuarios ni registros existentes |
| Actualización PWA | Instalar candidata HTTPS en Windows y Android, actualizar sin desinstalar/borrar IndexedDB; datos/cola/originales intactos; icono definitivo y aviso/manual update |
| Seguridad del panel | Revisar asesores de seguridad, grants, políticas acumuladas y Data API; capo_private no expuesto; sin secreto en build, repositorio ni logs |
| Transferencia futura | Registrar antes/después mismo ref/URL y repetir login, permisos, Realtime y evidencias; revisar acceso al panel/OAuth de la nueva organización |

Para probar API/RLS usar la clave publicable y JWT de cada sesión SOLO en herramientas locales seguras; nunca service_role, SQL Editor privilegiado ni tokens pegados al chat. Probar peticiones forzadas además de botones ocultos. No almacenar tokens en archivos de pruebas compartidos. El SQL 06 permite contrastar visibilidad de una sesión en base dentro de una transacción de solo lectura; tampoco sustituye las pruebas de Auth/API/Storage/Realtime anteriores.

No publicar definitiva si falla aislamiento, persistencia, revocación, integridad o sincronización. Si correo o Android siguen pendientes, dejarlo explícito en la presentación y limitar el uso a aceptación con datos ficticios. No usar la urgencia para desactivar confirmación, RLS o JWT.
