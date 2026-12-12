# Verificación de CAPO Auditorías v1.3.1 DEMO

Fecha: 11 de diciembre de 2026. Perfiles aislados; información ficticia y videos sintéticos. El proyecto anterior se respaldó antes de editar. No se reinician ni migran destructivamente las bases existentes.

## Regresión

**42/42 pruebas de lógica aprobadas. 34/34 pruebas de navegador aprobadas** en una ejecución completa. Se repitieron y aprobaron los cuatro casos específicos de PDF e iconos después de comprobar también el atajo de impresión y el archivo abierto en el visor. Se mantienen importación de checklist, cronograma, historial, fotos, dictado simulado, validación de finalización, equivalencias, antecedentes y conflictos entre ventanas.

## Inicio y filtros

Comprobado el único acceso Iniciar control en las pantallas principales, su navegación móvil y la ausencia del formulario de filtros duplicado en el detalle. Los tres seguimientos nuevos persisten sin modificar la relación histórica. Resolución mantiene exactamente sus dos opciones. Dirección y sector respetan los filtros, incluso al volver desde la vista previa.

## Selección de intervenciones

Comprobados Observado, comentario en OK, fotografía, video como única evidencia, acción de seguimiento, reclamo y resolución revertida. Se excluyen OK/No aplica/pendientes vacíos. Se comparan los datos antes/después para verificar que las proyecciones no modifican originales. Un caso sin intervenciones produce un informe breve y un Excel válido con encabezados sin filas de checklist.

## Excel, PDF, impresión y compartir

Una sola hoja Controles, encabezados fijos, filtros y fechas tipadas. Códigos de sucursal con ceros iniciales conservados; fórmulas ingresadas por el usuario tratadas como texto. Firmas y fotografías incrustadas en la misma hoja; sin UUID ni referencias CA- de auditoría, tampoco enlaces blob temporales.

Pruebas de ZIP y Web Share simulado: el video adjunto coincide byte a byte con el original. La selección por sector excluye los controles y evidencias de otros sectores. El PDF se genera directamente desde la misma selección mediante pdfmake y fuentes locales; se probó adjuntarlo automáticamente con sus videos originales al compartir. La disponibilidad de destinos reales de Web Share depende del sistema operativo.

Se comprobaron seis PDFs: descarga directa, visor de impresión, generación offline, impresión HTML con los encabezados automáticos activados y dos documentos largos. Extracción de texto y metadatos: sin URL del origen, usuario del alojamiento, referencias al proveedor, rutas técnicas, códigos de auditoría ni enlaces externos generados. Conservación comprobada de notas, captions, firma y 450 repeticiones de texto largo. PDF renderizado e inspeccionado visualmente con herramientas independientes. El caso breve con observación, fotografía, notas y firma cabe en una página A4. Se conservan fotos, firma opcional/papel y observaciones pertinentes. Los informes largos pueden ocupar varias páginas según el contenido.

## Firma manuscrita

Dibujo mediante mouse y eventos táctiles, limpieza, confirmación, aclaración y fecha/hora. Persistencia de borrador y restauración; invalidación al modificar el contenido firmado. Firma incrustada en Excel e impresión. No se presenta como firma digital certificada.

## Video y almacenamiento

Video WebM real de prueba: carga, lectura de duración, reproducción offline, eliminación antes de finalizar, descarga original idéntica, respaldo/restauración y checksum. Rechazo de duración superior a 30 segundos, tamaño superior al configurado, metadatos/tipos inválidos y espacio insuficiente. Cambiar límites no elimina videos existentes. Los respaldos previos sin campos nuevos siguen siendo válidos. Un checksum incorrecto impide restaurar el video alterado.

## Actualización y offline

Service worker real bajo la subruta pública: detección automática, Más tarde, recarga offline y Actualizar ahora. Comparación exacta de todo IndexedDB, incluidas fotos, firma y video. Un fallo simulado de guardado impide activar/recargar. La integridad SHA-256 impide aceptar una publicación incompleta; el caché de otra aplicación simulada se conserva.

La aceptación del despliegue se verifica adicionalmente desde un perfil temporal que mantiene la versión pública anterior, con datos ficticios. El resultado de esa comprobación pública y del workflow se comunica en la entrega de la actualización.

## Instalación e icono

Chrome Windows y Android emulado: manifiesto e iconos válidos y sin errores de instalabilidad. La identidad del manifiesto continúa siendo `/capo-auditorias-demo/`. La imagen original del icono se conserva sin cambios; se generan versiones redimensionadas sin recorte ni rediseño y un favicon ICO con varios tamaños. Los nombres nuevos demo4-4d0f2e06 permiten detectar un cambio en el campo icons del manifiesto y evitar reutilizar rutas anteriores. Se verificó igualdad binaria con el icono definitivo anterior, tamaños y SHA-256. Buscar actualizaciones verifica red, versión, identidad e iconos; la prueba offline confirma que no simula una comprobación en red. Se mantiene la URL canónica del manifiesto y la misma identidad PWA.

## Límites pendientes

Falta probar la captura de cámara, codecs y destinos de compartir en un Android físico. El dictado real y los permisos dependen del navegador. El refresco del icono de un acceso directo ya instalado depende de Chrome/Android/Windows y puede requerir una confirmación en «Revisar actualización de la aplicación». No hay API web que permita imponer esa decisión al sistema; no se desinstala ni se borran datos para forzarla. No se garantiza el modo de ventana independiente a través de la automatización de Chrome.

Excel y PDF no reproducen videos incrustados: contienen la identificación y se comparten junto con los originales. El PDF se genera y comparte directamente. Su visor/diálogo de impresión depende del navegador; si se bloquea la ventana, se ofrece el archivo descargado. El menú nativo que imprime una página HTML fuera del flujo de informes puede tener configuraciones del usuario; los botones de CAPO y Ctrl+P dentro del informe usan el PDF ya generado, sin los encabezados de la página web. Los videos y respaldos grandes pueden consumir mucha memoria/almacenamiento. La limpieza de datos del navegador o pérdida del equipo requiere recuperar un respaldo externo.

No hay autenticación ni sincronización remota; no se creó Supabase ni se contrataron servicios pagos. No se publica el checklist interno ni datos reales.
