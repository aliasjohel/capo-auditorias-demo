# Verificación de CAPO Auditorías v1.3 DEMO

Fecha: 11 de diciembre de 2026. Perfiles aislados; información ficticia y videos sintéticos. El proyecto anterior se respaldó antes de editar. No se reinician ni migran destructivamente las bases existentes.

## Regresión

**40/40 pruebas de lógica aprobadas. 30/30 pruebas de navegador aprobadas** en una ejecución completa. Tras los ajustes visuales de impresión y proporción de imágenes se repitieron y aprobaron los tres casos afectados de informes, PDF y actualización. Se mantienen importación de checklist, cronograma, historial, fotos, dictado simulado, validación de finalización, equivalencias, antecedentes y conflictos entre ventanas.

## Inicio y filtros

Comprobado el único acceso Iniciar control en las pantallas principales, su navegación móvil y la ausencia del formulario de filtros duplicado en el detalle. Los tres seguimientos nuevos persisten sin modificar la relación histórica. Resolución mantiene exactamente sus dos opciones. Dirección y sector respetan los filtros, incluso al volver desde la vista previa.

## Selección de intervenciones

Comprobados Observado, comentario en OK, fotografía, video como única evidencia, acción de seguimiento, reclamo y resolución revertida. Se excluyen OK/No aplica/pendientes vacíos. Se comparan los datos antes/después para verificar que las proyecciones no modifican originales. Un caso sin intervenciones produce un informe breve y un Excel válido con encabezados sin filas de checklist.

## Excel, PDF, impresión y compartir

Una sola hoja Controles, encabezados fijos, filtros y fechas tipadas. Códigos de sucursal con ceros iniciales conservados; fórmulas ingresadas por el usuario tratadas como texto. Firmas y fotografías incrustadas en la misma hoja; sin UUID ni referencias CA- de auditoría, tampoco enlaces blob temporales.

Pruebas de ZIP y Web Share simulado: el video adjunto coincide byte a byte con el original. La selección por sector excluye los controles y evidencias de otros sectores. El PDF se genera desde la misma selección; se probó adjuntarlo con sus videos originales al compartir. La disponibilidad de destinos reales de Web Share depende del sistema operativo.

PDF renderizado e inspeccionado visualmente. El caso de dos intervenciones, video identificado, notas y firma cabe en una página A4. Se conservan fotos, firma opcional/papel y observaciones pertinentes. Los informes largos pueden ocupar varias páginas según el contenido.

## Firma manuscrita

Dibujo mediante mouse y eventos táctiles, limpieza, confirmación, aclaración y fecha/hora. Persistencia de borrador y restauración; invalidación al modificar el contenido firmado. Firma incrustada en Excel e impresión. No se presenta como firma digital certificada.

## Video y almacenamiento

Video WebM real de prueba: carga, lectura de duración, reproducción offline, eliminación antes de finalizar, descarga original idéntica, respaldo/restauración y checksum. Rechazo de duración superior a 30 segundos, tamaño superior al configurado, metadatos/tipos inválidos y espacio insuficiente. Cambiar límites no elimina videos existentes. Los respaldos previos sin campos nuevos siguen siendo válidos. Un checksum incorrecto impide restaurar el video alterado.

## Actualización y offline

Service worker real bajo la subruta pública: detección automática, Más tarde, recarga offline y Actualizar ahora. Comparación exacta de todo IndexedDB, incluidas fotos, firma y video. Un fallo simulado de guardado impide activar/recargar. La integridad SHA-256 impide aceptar una publicación incompleta; el caché de otra aplicación simulada se conserva.

La aceptación del despliegue se verifica adicionalmente desde un perfil temporal que mantiene la versión pública anterior, con datos ficticios. El resultado de esa comprobación pública y del workflow se comunica en la entrega de la actualización.

## Instalación e icono

Chrome Windows y Android emulado: manifiesto e iconos válidos y sin errores de instalabilidad. La identidad del manifiesto continúa siendo `/capo-auditorias-demo/`. La imagen original del icono se conserva sin cambios; se generan versiones redimensionadas sin recorte ni rediseño y un favicon ICO con varios tamaños. Los nuevos nombres de archivo permiten refrescar las referencias del manifiesto y el caché de la app.

## Límites pendientes

Falta probar la captura de cámara, codecs y destinos de compartir en un Android físico. El dictado real y los permisos dependen del navegador. El refresco del icono de un acceso directo ya instalado depende de Chrome/Android/Windows y puede demorarse; no se deben borrar datos para forzarlo. No se garantiza el modo de ventana independiente a través de la automatización de Chrome.

Excel y PDF no reproducen videos incrustados: contienen la identificación y se comparten junto con los originales. Para PDF se usa el diálogo del navegador; después se selecciona el archivo guardado para adjuntarlo con los videos. Los videos y respaldos grandes pueden consumir mucha memoria/almacenamiento. La limpieza de datos del navegador o pérdida del equipo requiere recuperar un respaldo externo.

No hay autenticación ni sincronización remota; no se creó Supabase ni se contrataron servicios pagos. No se publica el checklist interno ni datos reales.
