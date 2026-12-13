# CAPO 1.3.1 y candidata 2.0 RC2

Comparación y corrección del 13/12/2026. Base aprobada: `main`, commit `18cfe609c9060b95b31bbbd9a8890b1b14ef525e`, versión `1.3.1-demo.4`. Candidata corregida: `2.0.0-rc.2`, en el mismo enlace https://aliasjohel.github.io/capo-auditorias-candidata/ . No es publicación definitiva.

## Error reproducido y causa

El error «Otra ventana modificó la cuenta» se reprodujo en una prueba determinista antes de corregirlo. `AccountStore.reconcile` genera un token local nuevo después de cada lectura de sincronización. El editor podía conservar un token anterior mientras se firmaba o finalizaba; una lectura propia de Realtime o del sondeo periódico provocaba entonces un falso conflicto entre ventanas. El refresco de interfaz también reemplazaba el objeto del editor durante formularios/diálogos y cerraba el menú móvil abierto al reconstruir la navegación.

La RC2 conserva una referencia a la vista que cada ventana leyó. Al guardar, compara los registros realmente editados con esa vista y con el estado local actual. Permite incorporar el cambio si esos registros siguen intactos y conserva los registros remotos ajenos a la edición. Rechaza modificaciones concurrentes reales del mismo registro y mantiene las revisiones del servidor, la idempotencia y la cola de recuperación. Los tokens de vistas distintas no se reutilizan cuando la vista enviada y el estado combinado difieren.

El refresco ya no sustituye los datos mientras se edita una auditoría, se usa un formulario o está abierto un diálogo. Comprueba además que no haya empezado un nuevo guardado durante la lectura asíncrona. Fuera del editor actualiza los datos y conserva el menú lateral abierto. La sincronización y la comprobación remota de permisos siguen funcionando; esta protección visual no concede permisos ni desactiva la revocación.

No se borran ni migran bases locales, colas, conflictos, firmas o evidencias. No cambian nombres de IndexedDB, versiones del esquema, identidad de la PWA, sesión, iconos ni ámbito del service worker. No se repiten migraciones ni se cambian políticas de Supabase.

## Comparación de funciones y permisos

La comparación AST de 23 funciones de interfaz confirma que todas existen: 22 conservan exactamente su cuerpo de 1.3; `selectedReports` añade el filtro de autorización por sucursal. Los módulos de dominio, checklist, equivalencias, informes, exportación, PDF, video, firma y catálogo ficticio son iguales a la base. Los estilos originales permanecen completos; se agregaron acceso y panel de sincronización. El resultado verificable está en `comparacion-1.3-2.0-rc2.json`.

| Función aprobada | Conservación en 2.0 | Restricción o diferencia explícita |
| --- | --- | --- |
| Diseño, navegación y menú móvil | Mismas pantallas, colores, iconos y rutas; se corrige el cierre por Realtime | Se agregan login, estado de sincronización y nombre del rol. Android utiliza el mismo menú lateral desplegable |
| Configuración de sucursales | Formulario, altas, edición, activación y orden conservados | Administrador; Auditor y Dirección no administran catálogos |
| Sectores y controles | Formularios, alcance por sucursal, orden, desactivación y equivalencias conservados | Administrador; se leen los catálogos autorizados desde CAPO |
| Importación de Excel | Lector, vista previa, duplicados, actualización y confirmación conservados | Administrador, en Configuración → Puntos de control |
| Cronograma | Misma pantalla Cronograma e historial | Solo registros de sucursales autorizadas |
| Borradores | Creación, guardado, continuación y persistencia conservados; firma/finalización corregidas | Auditor edita auditorías propias en sucursales habilitadas; Administrador administra; Dirección no edita |
| Historial y filtros | Misma tabla, filtros, detalle y alcances | Solo información autorizada |
| Observaciones y reincidencias | Estados, antecedentes, seguimiento, equivalencias y resolución conservados | Escritura según rol/propiedad/sucursal; no se convierten comentarios en irregularidades automáticamente |
| Fotografías | Captura/selección, compresión, descripciones, informes y originales conservados | Evidencias remotas privadas |
| Videos | Selección/cámara, validación, reproducción, originales, descarga y compartir conservados | La candidata mantiene el límite remoto de 20 MB por archivo; no se amplía capacidad paga. La 1.3 permitía configurar hasta 100 MB locales; no se promete esa capacidad remota |
| Dictado por voz | Mismo reconocimiento, revisión y confirmación antes de guardar | Depende de Chrome, permisos y disponibilidad del servicio del dispositivo |
| Firma del encargado | Mismo trazo, nombre, vista previa, invalidación tras cambios e inclusión en informe | Corrección del guardado durante sincronización; Dirección no firma |
| Excel y PDF | Mismos generadores, fotos, firma, selección de controles, filtros, sectores y videos originales | Se comprueba permiso de informe por sucursal antes de exportar |
| Respaldos | Exportación JSON de la vista autorizada y originales conservada | Restauración general en 1.3 se sustituye por migración revisada para Administrador; recuperación de colas por cuenta valida proyecto/UUID/integridad. No restaura permisos ni sesiones |
| Actualización manual | Buscar actualizaciones, aviso Actualizar ahora/Más tarde y conservación de IndexedDB | Está en Copias de seguridad, como en la versión anterior. Mantiene la identidad instalada de esta candidata |

El botón **Configuración** existe para Administrador. Su ausencia en Auditor/Dirección es una restricción deliberada del rol. El perfil ahora muestra el nombre en español y la indicación «Configuración: solo Administrador». La funcionalidad no fue eliminada.

La 2.0 no carga automáticamente el catálogo DEMO ni importa el almacenamiento de 1.3. Conserva los catálogos ya cargados en CAPO y la separación de cuentas. Importar datos o un respaldo sigue siendo una operación explícita, evitando mezclar contenido de prueba con información empresarial.

## Pruebas y conservación

- Prueba previa de firma/finalización: falló exactamente con el mensaje denunciado. Corregida: aprobada, incluyendo un sector recibido mientras se editaba que no puede borrarse accidentalmente.
- Edición concurrente real de dos ventanas del mismo registro: continúa rechazada; la edición más reciente y su cola permanecen intactas.
- 71 pruebas unitarias, de seguridad y SQL local aprobadas, incluidas recuperación, revisiones, idempotencia, permisos, evidencias y revocación.
- 34 regresiones de navegador de la funcionalidad 1.3 aprobadas: Excel/PDF, filtros, video, firma, dictado simulado, historial, móvil y actualización real del service worker sin perder borradores.
- 9 pruebas de navegador 2.0 aprobadas: roles, Configuración y Excel con Administrador, firma/finalización en pantalla móvil durante lecturas de sincronización, Auth y recuperación.
- Supabase real, dos sesiones independientes: se crearon únicamente auditorías nuevas marcadas «ACEPTACIÓN · regresión firma». Administrador editó una auditoría diferente mientras Auditor firmó y finalizó la suya; se verificaron firma, fotografía, video original, cola vacía y persistencia tras recarga. No se resetearon cuentas ni borradores anteriores.
- Respaldo de fuentes anterior al cambio: `E:\Respaldos\CAPO-pre-conflicto-firma-20261213T164332Z.zip`. La publicación anterior sigue disponible en el historial del repositorio compilado.

## Actualizar sin descartar trabajo abierto

Si la instancia anterior todavía muestra el error y tiene cambios en pantalla que no pudo guardar, descargar primero **Copias de seguridad → Descargar respaldo JSON**. Ese respaldo incluye la vista actual y las evidencias; no confundirlo con la exportación de la cola, que solo contiene lo ya persistido. No borrar datos, reinstalar ni cerrar una edición no respaldada.

Con el respaldo conservado, usar **Buscar actualizaciones → Actualizar ahora**. Si la versión anterior bloquea la recarga debido al guardado fallido, conservar el respaldo antes de cerrar todas las ventanas de la candidata y volver a abrirla. La RC2 se identifica en el pie como `2.0.0-rc.2`. La nueva versión conserva las colas ya almacenadas; no puede recuperar por sí sola texto que la instancia anterior nunca llegó a persistir y que no se haya respaldado.

Pendiente repetir en Android físico el caso original, incluidos trazo táctil, cámara/galería y actualización instalada. Las pruebas automatizadas móviles no sustituyen el teléfono real. SMTP/correo continúa pendiente por decisión del usuario. No se modificó Aren ni se contrataron servicios.
