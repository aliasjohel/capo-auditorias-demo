# Resultados CAPO Auditorías 2.0 — 12/12/2026

Rama `develop/v2-multiusuario`. Proyecto exclusivo **CAPO auditorias**, `pvbrrjaceohzievqhqjp`, organización `htwovomlnqzstbedmrsr`, región `sa-east-1`. Identidad comprobada por Management API antes de cada modificación remota. Horas de Buenos Aires (UTC−3); SQL conserva UTC.

## Resultado remoto

Se habilitó únicamente `supabase-capo` en desarrollo por autorización expresa, reutilizando el PAT cifrado. Management API permitió instalar las fases y desplegar funciones; el SDK oficial permitió probar Auth, RPC, Storage y Realtime reales. No fue necesario otro OAuth. La actualización aislada de la configuración preservó las demás conexiones.

Respaldo previo: `E:\Proyectos\capo-auditorias-demo-respaldo-desarrollo-remoto-20261212`, con fuentes e historial Git, excluyendo credenciales, dependencias y artefactos. El PAT sigue en `%LOCALAPPDATA%\CAPO-Codex\capo-desarrollo.dpapi`, protegido para usuario Windows y SYSTEM. No se volvió a pedir, no se publicó ningún respaldo ni se redujo TLS o alteró el antivirus.

| Fase | Resultado | Hora local |
| --- | --- | --- |
| 01 | Sin repetir; huella `3fb9844e…`; fecha original `2026-12-12 19:32:15.981555+00` intacta | Original 16:32 |
| 02 — seguridad/RPC | Aplicada y verificada | 22:24:51 |
| Bucket privado | Creado por API Storage, 20 MB, tipos de foto/video autorizados | 22:29:35 |
| 03 — políticas Storage | Aplicada | 22:29:49 |
| 04 — permisos/Realtime | Aplicada | 22:29:55 |
| Revisión posterior | Cuatro índices de FK; helper de plataforma sin EXECUTE para clientes | 22:44:07 |

Cinco tablas CAPO con RLS, sin SELECT para `anon` ni INSERT/UPDATE/DELETE directo para `authenticated`. Las RPC validan cuenta, sesión, sucursal, rol y revisión. Las tablas de recibos y registro privado no ofrecen acceso directo por diseño.

`capo-admin` está ACTIVE con `verify_jwt=true` y valida también sesión, proyecto, origen y rol. La candidata usa origen/retorno local `http://127.0.0.1:4174`; ambos son configurables para HTTPS. La función temporal de preparación quedó sustituida por respuesta 410 y JWT requerido: ya no contiene aprovisionamiento ni acceso administrativo.

Se crearon **cinco cuentas Auth sintéticas**, cuatro perfiles y registros de ACEPTACIÓN. Contraseñas aleatorias y material temporal permanecen cifrados con DPAPI fuera de Git. **No se ejecutó 05** para Alejandro ni se introdujeron datos empresariales. Los catálogos, auditorías y evidencias sintéticos siguen disponibles para revisión; su eliminación requiere autorización.

## Pruebas

| Conjunto | Resultado | Alcance |
| --- | --- | --- |
| Integración SDK/Supabase real | **38/38** | Sesiones, roles, RLS, RPC, Storage, Realtime, conflictos y administración |
| Edge con Supabase real | **10/10** | Dos contextos independientes, IndexedDB nativo, edición compartida, offline/reconexión |
| Recuperación en navegador real | **2/2** | Exportación con originales sin sesiones; restauración sin duplicar pendientes |
| Unitarias/SQL aplicación | **67/67** | Incluye aprovisionamiento acotado; PostgreSQL embebido donde corresponde |
| Regresión navegador DEMO | **34/34** | Editor, informes, PDF, Excel, videos, firma, persistencia, SW e instalación emulada |
| Acceso v2 simulado | **2/2** | UI y errores de acceso; complemento de las pruebas reales |
| Python Windows | **30/30** | DPAPI/ACL, diagnósticos, aislamiento de conexiones, verificador actual y bloqueo de retorno al punto inicial |
| SQL posterior | **2/2** | Paquete completo y revisión idempotente local, 01 intacta, helper sin EXECUTE cliente |
| Compilaciones | **2/2** | `npm run build` y `npm run build:v2` |

Las repeticiones de SQL de las pruebas ocurren exclusivamente en la base embebida; no se repitió 01 en Supabase. Las pruebas reales no simulan respuestas: la interceptación de navegador solamente bloquea otros proyectos y verifica CAPO antes de solicitudes que modifican estado. No se guardaron HAR ni trazas con credenciales.

Rechazos comprobados realmente: contraseña incorrecta, cuenta sin membresía, sucursal ajena, escritura de Dirección, autopromoción, escritura directa, descarga privada desde otra sucursal/cuenta ajena/anónimo, URL pública de evidencia privada, tipo/ruta inválidos, duración declarada excesiva y administración desde Dirección.

El reintento de una operación no duplica revisión; una revisión antigua produce conflicto explícito. Realtime recibió un cambio real del borrador. La baja de una cuenta bloqueó lectura aun con JWT ya emitido y la reactivación autorizada funcionó.

Video WebM y firma sincronizaron con igualdad de bytes. Edge verificó **recarga completa offline** conservando sesión, observaciones y video original; al reconectar se vació la cola y la otra cuenta recibió el cambio. La candidata no abrió la base DEMO.

Medición parcial de aceptación a las 22:36:33: tablas CAPO **155.648 bytes**, evidencias **61.869 bytes**, **2 objetos**, con deduplicación por hash. Es una medición de recursos CAPO, no de cuota, facturación, tráfico ni consumo total del proyecto. No se cambió ningún plan.

[Resultados sanitizados de integración real](aceptacion-v2-20261212.json). Capturas y artefactos locales permanecen ignorados en `_work/`.

## Operación que requiere Owner/Admin

La petición autenticada `PATCH /v1/projects/pvbrrjaceohzievqhqjp/config/auth` devolvió **HTTP 403** al intentar cerrar altas públicas y configurar Site URL/redirects. No se amplió PAT ni rol, ni se eludió la restricción.

Estado leído: `disable_signup=false`, acceso anónimo deshabilitado, email habilitado y confirmación requerida, `site_url=http://localhost:3000`, redirects vacíos y SMTP personalizado sin configurar. La app no ofrece registro y las cuentas sin membresía no acceden a CAPO, pero **el servicio conserva altas públicas**. Esto bloquea la publicación definitiva.

Intervención puntual de Owner/Admin, exclusivamente en CAPO:

1. Authentication → configuración de usuarios: deshabilitar nuevas altas públicas; mantener email/contraseña, confirmación y acceso anónimo deshabilitado.
2. Authentication → URL Configuration: para aceptación local, Site URL y Redirect URL exactas `http://127.0.0.1:4174/`. Para HTTPS usar la URL aprobada con subruta exacta y sin comodines; alinear `CAPO_APP_URL` y `CAPO_ALLOWED_ORIGIN` del handler desplegado.
3. Authentication → Email Templates: invitación/recuperación con `token_hash` y `type=invite` / `type=recovery` según la [guía preparada](../manual-supabase/README.md). Configurar remitente SMTP autorizado únicamente si existe una alternativa sin contratar servicios. Sin correo aprobado no puede validarse entrega real. No compartir credenciales por chat.
4. Revisar política de contraseñas fuertes. El asesor avisa que la protección de contraseñas filtradas no está activa; Supabase la ofrece en [Pro o superior](https://supabase.com/docs/guides/auth/password-security). No se contrató un plan para eliminar ese aviso.

Las migraciones, funciones, almacenamiento privado y pruebas completadas no requirieron elevar Developer. Después de esta configuración puntual, el mantenimiento compatible puede continuar mediante el PAT exclusivo actual.

## Pendientes antes de entregar

- Completar Auth y verificar entrega, expiración, invitación y recuperación de contraseña reales. Inicio con contraseña y sesión sí fueron probados; correo no.
- Confirmar e incorporar la primera identidad empresarial mediante invitación y UUID verificado. No repetir 01–04 ni ejecutar ciegamente 05 sobre los perfiles de aceptación existentes.
- Aprobar el tratamiento de las cinco cuentas y datos sintéticos para entregar un entorno limpio: revisión/desactivación y eventual eliminación autorizada. No se borraron cuentas, evidencias ni IndexedDB.
- Preparar candidata HTTPS separada y probar dos **dispositivos físicos**, Chrome Android, codecs/grabación, archivos representativos e instalación/actualización del icono. Dos contextos Edge no equivalen a dos teléfonos; la actualización del icono instalado depende también de Chrome/Android.
- Validar checklist y contenido empresarial autorizado; no cargar planillas ni controles internos sin autorización.
- Quedan cinco avisos moderados en la cadena Node de ExcelJS (`glob`, `archiver`, `archiver-utils`, `zip-stream`, `exceljs`). No se forzó el salto de API de glob ni la degradación de ExcelJS que propone npm. Revisar mantenimiento antes de producción.
- Definir destino protegido y frecuencia de respaldos externos. Sincronizar no equivale a respaldar; los respaldos de base no incluyen automáticamente originales Storage. Se validó recuperación de cuenta, todavía no recuperación total de desastre del proyecto.

Offline permite seguir con datos disponibles hasta ocho horas desde la verificación implementada. No puede conocer una baja remota sin red; al reconectar rigen los permisos actuales. El servidor valida duración declarada, tamaño y existencia del objeto; no analiza la duración binaria del video. La app valida duración al adjuntar. No hay transcodificación ni análisis antivirus remoto.

## Publicación y continuidad

Se corrigieron los dos avisos altos fijando únicamente `exceljs > unzipper` a **0.12.5**, versión reparada para [Zip Slip](https://github.com/advisories/GHSA-2756-j7rr-9464), con lockfile actualizado. `npm audit`: **0 críticos, 0 altos, 5 moderados**. La aplicación usa `xlsx.load`/JSZip en memoria y `writeBuffer`, no la extracción a carpetas Node afectada; aun así se retiró la dependencia vulnerable del entorno de desarrollo. La revisión moderada pendiente es [el tratamiento de patrones de glob](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g). No se afirma ausencia total de vulnerabilidades. Las compilaciones y pruebas se repitieron después del cambio.

La repetición posterior cubrió 67 unitarias/SQL, 34 de regresión y 2 de acceso v2 simulado, además de ambas compilaciones. El asesor remoto final no informó errores: dos INFO por RLS sin política (tablas cerradas por diseño), un WARN por contraseñas filtradas y cinco INFO de índices todavía sin uso. El escaneo local de fuentes/archivos versionables y bundle v2 no encontró el PAT, las contraseñas sintéticas ni la clave privada temporal.

**No se publicó la definitiva ni se subió la candidata a Pages.** La DEMO pública sigue en `1.3.1-demo.4`, con su identidad instalada. No se modificaron Aren u otros proyectos, se realizaron transferencias ni eliminaciones, ni se contrataron servicios.

Aplicación, sesión e IndexedDB dependen del project_ref. Transferir el mismo proyecto no exige reescribir la app. La guarda administrativa actual también comprueba la organización de Alejandro: después de una transferencia autorizada deben verificarse la nueva organización y el PAT antes de ajustarla; no se relajó anticipadamente. [Continuidad de propiedad](TRANSFERENCIA-CAPO.md).

Verificación repetible sin escrituras: `scripts/verify-capo-development.py`. Comprueba huellas completas, fecha original 01, fases 02–04/revisión, RLS, bucket privado, Realtime y permisos. No pide PAT, no altera MCP ni repite migraciones.

Las fases se aplicaron por el paquete manual mediante Management API, usando `capo_private.install_steps` como registro. No se ejecutó `supabase db push` ni se reprodujo el SQL canónico completo. Antes de adoptar el historial de migraciones de CLI debe reconciliarse explícitamente con esta instalación; no lanzar `db push` sobre el proyecto ya instalado ni repetir 01.
