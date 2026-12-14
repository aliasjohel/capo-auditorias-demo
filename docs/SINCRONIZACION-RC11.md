# Sincronización y firmas: candidata RC11

14/12/2026. Publicación candidata; no versión definitiva.

**Actualización posterior:** se recibió y validó la copia local. El [diagnóstico y la recuperación comprobada están en RC12](INCIDENTE-SIRIA-RC12.md): había una solicitud de eliminación del borrador, no un guardado nuevo. Las referencias a la copia pendiente en este informe describen el estado al publicar RC11.

## Incidente y alcance comprobado

La auditoría SIRIA del 14/12 iniciada a las 09:51 está guardada como finalizada en Supabase, revisión 52. Los recibos muestran 52 revisiones del mismo autor, incluida la finalización y dos cambios posteriores de Resolución. Sus 12 fotografías y la firma del encargado tienen referencias a 13 objetos presentes, con tamaños concordantes. Esta comprobación de metadatos no prueba por sí sola la integridad de todos los bytes ni que la computadora no tenga cambios adicionales.

Se conservaron cifrados mediante DPAPI el registro, los últimos recibos, el resumen de operaciones y los metadatos de Storage. La investigación remota fue de lectura; no se modificó la auditoría, sus evidencias ni las migraciones. Los logs de llamadas al RPC no incluyen las dos versiones del conflicto: HTTP 200 también puede transportar una respuesta de conflicto. No permite clasificarlo por sí solo.

**Pendiente indispensable:** comparar la copia `CAPO-recuperacion-cuenta.json` de la misma ventana de Alejandro con el servidor. Hasta recibirla no se atribuye el incidente concreto a un falso positivo ni se elige una versión. La copia contiene datos de auditoría y originales; tratarla como información privada. No contiene credenciales de sesión.

## Fallos reproducidos y corrección

- Un recibo idempotente tardío podía reemplazar una revisión confirmada más nueva en IndexedDB. La prueba previa falló mostrando revisión 1 en lugar de 2. La aceptación ahora conserva la revisión mayor. Los hijos de una operación mantienen como base el recibo de su propia operación anterior; no se elevan arbitrariamente a revisiones ajenas.
- Una respuesta tardía podía agregar un conflicto de una operación que ya no estaba pendiente. Solo se registran conflictos de operaciones aún presentes.
- Dos ventanas de una misma cuenta coordinan la sincronización mediante Web Locks. La revisión del servidor y los recibos idempotentes siguen protegiendo distintos dispositivos y clientes anteriores.
- Los conflictos persistidos se vuelven a consultar con permisos actuales. Solo cuando coinciden exactamente tipo, identificador, sucursal, baja y todo el payload se reconoce que la operación ya está guardada. Se verifican los originales mediante sus referencias, tamaño y SHA-256. Se conserva una copia local de la operación y la versión compartida en recuperación; no se ejecuta una escritura remota para resolver esa igualdad.
- Si difiere cualquier dato, la operación y el conflicto continúan pendientes. Un original ausente o alterado impide reconocer igualdad, conservando las versiones y permitiendo procesar otros cambios autorizados.

No se desactivó CAS, RLS, validación de sesión, propiedad o sucursal. No hay fusión automática de diferencias, sobrescritura automática, borrado ni recreación de auditorías.

## Firmas con mouse

Administrador y Auditor dibujan y confirman firmas de Caja, Salón y encargado antes de finalizar, a 1280 y 1920 píxeles. Se comprueba el trazo real del canvas, su conservación durante una actualización de sincronización y las tres imágenes del detalle final. Las firmas se realizan desde **Continuar auditoría → Firmar este sector / Firma del encargado**. El detalle y los informes muestran firmas guardadas; no son lienzos de edición. No se reprodujo un bloqueo del mouse en ese flujo.

La nueva prueba detectó un defecto del simulador de Storage: guardaba el cuerpo multipart completo como si fuera la imagen. Se corrigió el simulador para probar la descarga y la integridad reales de los bytes; no se relajó la validación de evidencias.

## Validación

- 116 pruebas unitarias y de Postgres local: permisos, CAS, idempotencia, datos, recuperación, firmas, exportaciones y catálogo.
- 63 pruebas del navegador multiusuario: tres roles, móvil de 320 a 768 píxeles, escritorio, rechazos, cambio de cuenta, firmas, recuperación tras recarga y dos ventanas sincronizando simultáneamente.
- 34 pruebas de regresión de la aplicación anterior: checklist, importación, medios, firmas táctiles, historial, informes, Excel, instalación y actualización.
- Las pruebas de escritura usan simuladores locales y PGlite; no crean personal, catálogos, auditorías ni evidencias ficticias en el proyecto compartido.

Publicada en [el mismo enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/), commit de distribución `9b70ff5fa9e3181b28f400630cda1eb18c65aa30`. Los 29 archivos publicados coinciden mediante SHA-256 con `dist-v2`. La sesión administrativa técnica existente comprobó las pantallas publicadas a 393 y 1280 píxeles emulados, con operaciones de negocio bloqueadas en la prueba: navegación, filtros, catálogos, personal, cuenta y cierre de sesión correctos. No se crearon fixtures compartidos. SMTP continúa pendiente.

La comprobación de la cola concreta y la prueba final en la computadora de Alejandro requieren su copia de recuperación. Android físico no se sustituye por la emulación.

## Procedimiento inmediato

1. En la misma ventana con el conflicto, desplegar el panel de sincronización, elegir **Recuperar cambios pendientes → Descargar copia de recuperación** y conservar el archivo antes de actualizar.
2. Compartir esa copia por el canal privado de trabajo para comparar versiones. No elegir todavía **Conservar mi versión** ni **Conservar versión compartida**.
3. Actualizar la candidata desde su enlace habitual conservando IndexedDB. No borrar datos del sitio, reinstalar limpiando almacenamiento ni cerrar sesión con pendientes.
4. Reintentar sincronización. Si ambas versiones son idénticas y sus originales verifican, RC11 reconoce el envío existente sin sobrescribirlo. Si difieren, continúa solicitando revisión explícita.
