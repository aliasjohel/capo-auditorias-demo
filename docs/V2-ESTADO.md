# CAPO Auditorías 2.0 — candidata local, pendiente de integración real

Actualización de acceso: el PAT propio de desarrollo restringido a CAPO ya está cifrado con DPAPI y se verificó realmente desde Windows PowerShell 5.1: Management API, ref/organización, autenticación MCP en lectura y registro íntegro del paso 01. Cinco tablas con RLS y conteos cero. Solo se habilitó `supabase-capo` en lectura; no hubo migraciones remotas realizadas por el agente. El usuario había ejecutado 01 manualmente; 02 sigue pendiente. [Acta de acceso y diagnósticos](PAT-CAPO-USO-LOCAL.md). OAuth ya no bloquea el desarrollo. Las afirmaciones anteriores sobre falta de acceso son históricas; la sincronización multiusuario real y su seguridad de aplicación continúan pendientes.

Fecha: 12 de diciembre de 2026. Rama: `develop/v2-multiusuario`.

Respaldo previo local: `E:\Proyectos\capo-auditorias-demo-respaldo-v2-20261212-130423`, incluidos los archivos fuente y el historial Git, sin dependencias ni artefactos de prueba.

La versión publicada continúa siendo **1.3.1-demo.4**. No se aplicó ninguna migración ni se desplegó ninguna función en Supabase. No se modificó Aren ni sus conexiones. La rama parte de `18cfe60`, que incluye PDF directo sin URL e iconos definitivos versionados.

## Identidad y autorización

Datos proporcionados por el usuario: organización Alejandro Díaz Auditorias, proyecto CAPO auditorios, región sa-east-1, plan gratuito, ref `pvbrrjaceohzievqhqjp`.

Se agregó únicamente el servidor MCP `supabase-capo` con `https://mcp.supabase.com/mcp?project_ref=pvbrrjaceohzievqhqjp&read_only=true`. No tiene una autorización OAuth confirmada. **La pertenencia a la organización, los permisos, el estado y el plan todavía no pudieron verificarse desde el servidor.** No debe interpretarse el project_ref indicado por el usuario como una verificación remota.

Las dos conexiones del plugin disponibles solo devolvieron aventura-de-palabras y aren-qa en consultas de descubrimiento. No se usaron para acceder a CAPO ni para escribir en ningún proyecto.

El fallo HTTPS inicial dejó de reproducirse después de que el usuario desactivó temporalmente la protección web de Avast. OAuth abrió la organización correcta, pero el rol Developer no puede aprobar ese flujo y la pantalla ofrece todos los proyectos actuales y futuros. No se autorizó el acceso. Supabase documenta que el registro dinámico no permite grants por proyecto: hace falta preparar un cliente OAuth estático con selección de proyectos. La conexión CAPO ahora tiene `read_only=true`; se verificó que el resto de la configuración local permanece idéntico. El [procedimiento para Alejandro, incluso a distancia](AUTORIZACION-CAPO.md), incluye el retorno manual de la CLI, el bloqueo si solo se ofrece acceso global y las comprobaciones de lectura previas a cualquier escritura. No se creó una aplicación OAuth estática ni se cambiaron roles.

OAuth continúa pendiente y no se reinició un consentimiento amplio. El usuario autorizó ahora una alternativa manual desde su panel: [paquete SQL y guía](../manual-supabase/README.md), con preflight de solo lectura, fases transaccionales, verificaciones y recuperación. La identidad debe confirmarse en la URL/cabecera del panel antes de cada ejecución. Esta autorización no permite usar conexiones de Aren ni supone que el agente tenga acceso remoto.

## Implementación local

- `src/multiuser/auth.js`: cliente Supabase fijado, PKCE, sesión por proyecto, acceso con contraseña, recuperación y validación de enlaces de invitación/recuperación. Sin llamada de registro público.
- `src/multiuser/local.js`: IndexedDB separado por proyecto y cuenta; guardado y cola en una misma transacción; control de cambios entre ventanas; no elimina pendientes al cerrar sesión. La base DEMO no se abre automáticamente.
- `src/multiuser/sync.js`: recuperación completa paginada, Realtime más reconciliación periódica, cola persistente, reintentos, recibos idempotentes y revisiones. Los cambios aún no enviados se compactan; las operaciones intentadas permanecen inmutables. Conflictos explícitos con archivo de recuperación de ambas versiones.
- `src/multiuser/media.js`: originales privados, huella SHA-256, deduplicación dentro de la auditoría, descarga verificada y reserva recuperable antes de enviar las evidencias de un control nuevo.
- `src/multiuser/runtime.js`: acceso, cierre, roles, indicadores/pendientes/reintento, administración mediante función segura, migración por selección y exportación de registros/evidencias del servidor. Conserva el editor, informes, Excel, PDF, firma, voz, fotos, video e icono existentes.
- `supabase/migrations/20261212160552_capo_multiuser.sql`: borrador ejecutado en Postgres local embebido para pruebas; RLS en todas las tablas, permisos explícitos, operaciones sin escritura directa, validación de sesión y cuenta activa, bitácora y Storage privado. Sin usuarios ni datos de prueba precargados.
- `supabase/functions/capo-admin/`: función del servidor con validación de origen, identidad de proyecto, sesión y administrador. No acepta cambios de permisos propios. Desactivar revoca acceso a datos antes de bloquear Auth. Clave administrativa exclusivamente en el entorno del servidor.

La modalidad 2.0 solo se activa con `--mode multiuser`. `npm run build` conserva la modalidad DEMO; `npm run build:v2` genera `dist-v2/`, que se ignora en Git. Sin la clave **publicable** del proyecto verificado, la candidata muestra configuración pendiente y no envía datos. No contiene claves administrativas.

## Roles previstos por las políticas

| Perfil | Acceso a datos | Escritura |
| --- | --- | --- |
| Administrador | Todo CAPO | Usuarios mediante servidor, catálogo, sucursales y controles |
| Auditor | Sucursales concedidas | Controles propios en sucursales habilitadas para auditar |
| Dirección | Sucursales concedidas | Ninguna |

Los roles y la actividad se leen de tablas protegidas; no se confía en `user_metadata` ni en claims antiguos para conceder permisos. Se consulta la sesión vigente en cada operación de datos/Storage. Offline se permite continuar datos disponibles hasta ocho horas después de verificar la cuenta; no puede detectarse una revocación remota mientras no hay red. Al volver la conexión, el servidor vuelve a exigir los permisos actuales.

## Configuración pendiente antes de la aceptación

1. Confirmar identidad y permisos con el paso 00 del paquete manual. OAuth puede resolverse por separado; no bloquea la ejecución manual autorizada. No crear proyectos ni ramas de Supabase.
2. Aplicar las fases 01–05 y consultas de verificación del paquete manual al proyecto confirmado; ejecutar asesores de seguridad y probar RLS/Storage desde cuentas reales. No ejecutar simultáneamente el SQL canónico y el paquete: son rutas alternativas del mismo esquema.
3. Deshabilitar altas públicas en Supabase Auth, además de no ofrecer registro en la aplicación. Configurar las URL exactas permitidas y plantillas de invitación/recuperación con `token_hash` y `type=invite`/`type=recovery`. No aceptar enlaces arbitrarios. Verificar correo, límites de envío, expiración y recuperación real.
4. Para la primera cuenta: confirmar el correo de Alejandro, invitarla con Auth Admin desde un entorno confiable y añadir **solo su UUID verificado** a `capo_members` como administrador. No adivinar cuentas ni usar un correo por defecto. Después, la gestión de colaboradores se hace desde CAPO. No se ejecutó este bootstrap.
5. Desplegar `capo-admin` con `CAPO_ALLOWED_ORIGIN` igual al origen de la candidata y `CAPO_APP_URL` con su ruta completa y barra final. Su `SUPABASE_URL` debe coincidir con CAPO. Mantener la clave administrativa exclusivamente en el entorno servidor; poner únicamente la clave publicable en `VITE_CAPO_PUBLISHABLE_KEY` del cliente. El bundle manual está generado desde el handler probado.
6. Publicar una candidata en ubicación de aceptación separada, revisar su manifiesto/alcance antes de instalar y probar dos dispositivos físicos/cuentas distintas. No reemplazar la DEMO ni cambiar su identidad hasta la aceptación y autorización de producción.

## Copias independientes y plan gratuito

La sincronización no es una copia de seguridad. La exportación remota preparada toma un snapshot de registros, permisos y bitácora, descarga originales verificados y genera un archivo independiente fuera de Storage. No crea otra copia de cada evidencia dentro de la cuota de Supabase. Guardar el archivo protegido fuera del navegador y conservar varias generaciones; el destino externo definitivo todavía no fue elegido. No se programaron respaldos ni se contrató un servicio.

La restauración propuesta selecciona registros explícitamente y evita duplicar UUID. Las cuentas, contraseñas, sesiones y permisos no se conceden automáticamente desde un respaldo: el administrador debe recrear/revisar la autorización usando `accessArchive` como referencia. Falta validar la recuperación completa contra Supabase real.

El [plan gratuito documentado](https://supabase.com/pricing) incluye 500 MB de base y 1 GB de archivos; el consumo real de CAPO no fue consultado. El indicador local preparado mide el bucket CAPO y sus tablas, no la facturación, tráfico, Auth ni el total de otros recursos del proyecto. Advierte al 80 % y pausa envíos cerca del límite de archivos. No cambia el plan. La [documentación de respaldos](https://supabase.com/docs/guides/platform/backups) recomienda exportaciones externas para el plan gratuito y aclara que los respaldos de base no incluyen archivos de Storage.

## Verificación y límites

Las pruebas nuevas se ejecutan con Postgres embebido, IndexedDB simulado y proveedores HTTP simulados, siempre con datos sintéticos. No equivalen a una certificación de Supabase remoto ni a una prueba en dos teléfonos.

Pendientes que impiden dar por terminada la candidata:

- Identidad/permisos reales por panel manual, Auth/correo efectivos, configuración de altas públicas, despliegue/asesores y pruebas remotas de Storage/Realtime. OAuth sigue pendiente de forma independiente.
- Pruebas de aceptación con dos dispositivos físicos y sesiones diferentes; recuperación de contraseña real, baja efectiva de cuentas y archivos de tamaño representativo.
- Probar los permisos de consulta, auditoría y emisión de informes con cuentas reales. Las banderas son independientes por sucursal; la aplicación filtra la emisión y la comprueba con una función de servidor cuando hay red. Quien puede leer datos puede conservarlos fuera de CAPO; no se promete impedir copias externas de datos ya consultados.
- La candidata limita el tamaño remoto configurable a 1–20 MB por evidencia, con máximo inicial de 30 s y duración configurable de 1–300 s. El servidor valida tamaño y duración declarados y la existencia del objeto privado. Se conserva el límite heredado de la DEMO por separado; un original local superior al techo remoto no se elimina y exige una decisión explícita antes de migrarlo. Falta verificar codecs, duración real y carga en Android físico.
- Validar la migración con el checklist autorizado de Alejandro cuando esté disponible. La vista previa permite seleccionar entidades, configuración y equivalencias; señala diferencias, exige confirmación y descarga un respaldo previo. No se selecciona nada automáticamente. Las equivalencias incompatibles requieren revisión.
- La cola y los conflictos ahora tienen una copia de recuperación independiente con integridad SHA-256, ligada al proyecto y cuenta. Conserva operaciones y originales, rechaza otra identidad o cambios incompatibles y no restaura permisos ni sesiones. Falta repetir su aceptación contra el servidor real.
- Auditoría de dependencias informa siete avisos preexistentes (cinco moderados y dos altos, vinculados a la cadena de ExcelJS). No se hicieron actualizaciones incompatibles a ciegas; deben resolverse/evaluarse antes de producción.

No hay autorización ni condiciones verificadas para sustituir la DEMO publicada.

## Pruebas realizadas el 12/12/2026

- `npm test`: **64/64** aprobadas: las 42 anteriores más 22 pruebas nuevas de Auth, permisos, RLS, Storage, administración, sincronización, conflictos, migración y persistencia. Las políticas se ejecutan en Postgres embebido; Auth y red se simulan donde se requiere proveedor.
- `npm run test:v2:e2e`: pruebas de navegador con HTTP/WebSocket interceptados, clave y usuarios sintéticos. Comprueban acceso sin registro, errores de credenciales, recuperación, persistencia de sesión, cierre, cuenta limpia sin abrir la base DEMO y navegación de Dirección. No envían solicitudes al Supabase real.
- `npm run build` y `npm run build:v2`: compilaciones separadas.
- Regresión completa de navegador: **34/34** aprobadas. Se corrigió una espera inestable de la prueba del menú móvil antes de la ejecución final. Los seis PDFs de prueba mantienen notas, evidencias y firmas y no contienen URL del origen, usuario de GitHub ni rutas técnicas; también pasan las comprobaciones de identidad/iconos de la PWA.
- Acceso multiusuario en navegador: **2/2** aprobadas con proveedor simulado. Verificación contra Supabase real: **pendiente**, no ejecutada.

Para abrir el esqueleto local: `npm ci` y `npm run dev:v2`, luego `http://127.0.0.1:4174/`. Sin configuración publicable verificada se muestra «Configuración de acceso pendiente». Esta pantalla no equivale a una candidata conectada para aceptación. No se publicó un enlace 2.0 ni se modificó la publicación de la DEMO.

## Continuidad de propiedad y última comprobación de acceso

La comprobación más reciente de `supabase-capo` informa `not_logged_in`. El endpoint del proyecto en solo lectura respondió HTTP 401 a la inicialización sin credenciales; no se obtuvo una sesión autenticada ni se pidió otro consentimiento. La configuración local tampoco tiene un cliente OAuth estático. Faltan confirmar la selección exclusiva de CAPO, finalizar el consentimiento y completar el retorno/canje en Codex. No se ampliaron permisos ni se usaron las conexiones de Aren.

La posible transferencia del mismo proyecto a la organización de la empresa está contemplada en [TRANSFERENCIA-CAPO.md](TRANSFERENCIA-CAPO.md). Se centralizó su identidad pública sin depender de la organización; los nombres de las bases locales y la clave de sesión permanecen iguales. Las pruebas sintéticas verifican continuidad de la cola, rechazo de otra URL y preservación de permisos actuales. No se ejecutó ninguna transferencia.

Respaldo previo de esta etapa: `E:\Proyectos\capo-auditorias-demo-respaldo-transferencia-20261212-141725`.

## Alternativa manual preparada

Respaldo previo: `E:\Proyectos\capo-auditorias-demo-respaldo-manual-20261212-154148`. Se preparó [manual-supabase/README.md](../manual-supabase/README.md): instalación transaccional 01–05 con verificaciones por fase, preflight 00, comprobación de sesión RLS de solo lectura 06, bloqueo/reapertura sin eliminación, configuración Auth/Storage/Realtime/Edge y acta de aceptación pendiente. Solo se distribuye contenido técnico sin secretos ni datos reales. El bucket se crea por Dashboard/API, no escribiendo metadatos de Storage por SQL.

Se reforzaron recibos idempotentes para comprobar contenido y permisos actuales, y la validación de cuenta Auth confirmada/no bloqueada/no anónima/no eliminada en cada operación. Las invitaciones conservan la subruta completa configurada mediante CAPO_APP_URL. Verificación final: **66/66** pruebas unitarias/SQL, **34/34** regresión de navegador, **2/2** acceso v2 simulado y build v2 correcto. [Resultados y límites](../manual-supabase/RESULTADOS-LOCALES.md). No hay migraciones remotas ejecutadas ni nueva publicación.
