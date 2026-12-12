# CAPO Auditorías v1.3 DEMO

Aplicación instalable, local y offline. Mantiene 51 ejercicios ficticios, cinco sectores y cero sucursales/auditorías en un perfil nuevo. No contiene el checklist operativo interno, autenticación ni sincronización remota.

## Instalación y actualización

Abrir https://aliasjohel.github.io/capo-auditorias-demo/ en Chrome con conexión y esperar la primera carga completa. Windows: menú → Instalar aplicación. Android: menú → Agregar a la pantalla principal → Instalar. No requiere Node.js para usarla.

Se buscan actualizaciones al abrir, volver al primer plano, recuperar red y periódicamente. El aviso ofrece **Actualizar ahora** y **Más tarde**. La recarga espera el guardado y se bloquea si hay errores o una evidencia en proceso. SHA-256 verifica todos los archivos antes de aceptar una compilación. Actualizar no borra IndexedDB ni datos locales.

El icono definitivo fue proporcionado para esta publicación. Sus elementos y proporciones se conservan; solo se generaron los tamaños necesarios. La identidad instalada continúa siendo `/capo-auditorias-demo/`. Chrome y el sistema operativo administran el refresco de iconos de accesos directos, que puede tardar y requerir cerrar/reabrir la aplicación. No borrar datos para intentar actualizar un icono.

## Uso y seguimiento

**Iniciar control** es el único acceso de inicio y está debajo de Inicio en el menú. En móviles se abre desde el botón de menú. Los controles en curso, el historial, el cronograma y la importación de checklist Excel se conservan.

El seguimiento admite **Informado**, **Pendiente de gestión** y **Pendiente de autorización**. Sin una elección explícita se muestra “Sin seguimiento registrado”. La resolución conserva **Pendiente / Solucionada**. Las relaciones históricas, antecedentes, UUID y referencias anteriores se mantienen internamente y en respaldos; las clasificaciones anteriores se muestran con su significado original cuando corresponde. No se convierten automáticamente en gestiones nuevas.

## Selección e informes

Historial detallado y todos los informes usan una selección centralizada: Observado, texto, fotos, videos, acción de seguimiento, reclamo, antecedentes o una resolución registrada. OK, No aplica y pendientes sin intervención se excluyen de la presentación. Los originales permanecen completos.

Los filtros y las opciones de Dirección/sector se eligen una sola vez en la pantalla inicial. Se conservan al regresar y se aplican a vista previa, Excel, compartir e impresión. Los borradores requieren selección explícita; se identifican como provisionales. Las notas generales y del encargado se pueden excluir del extracto sectorial. La firma siempre corresponde a la visita completa.

Excel contiene una única hoja **Controles**, con filtros, encabezados fijos, texto ajustado y fotografías/firmas incrustadas. Los videos se identifican por nombre y se entregan como archivos originales adjuntos. Si el dispositivo no comparte varios archivos, se descarga un ZIP con el Excel y los videos. Los informes no muestran códigos CA- ni UUID de auditoría.

Para PDF: **Imprimir / guardar PDF**. Los videos se identifican con nombre, duración y tamaño; no se incrustan como reproductores ni se usan enlaces temporales. Para enviar el PDF con sus videos, guardarlo y seleccionarlo en **Compartir PDF y videos**. Si el sistema no admite compartir ese conjunto, se descarga un ZIP. También se pueden descargar/compartir los videos individuales.

## Evidencias en video

Adjuntar desde galería/computadora o utilizar **Grabar video** en móviles con cámara compatible. La cámara del teléfono puede grabar más tiempo: CAPO valida la duración y el tamaño antes de guardar. Se conserva el original, sin compresión ni recorte.

Límites iniciales por video: **30 segundos y 20 MB**. En **Copias de seguridad → Límites de video** pueden configurarse entre 1–300 segundos y 1–100 MB. El cambio afecta a nuevas cargas; no elimina evidencias existentes. Se verifican tipo, duración legible, tamaño y espacio disponible. Se admite MP4, WebM, MOV, 3GP u Ogg solo cuando el navegador puede leerlos/reproducirlos. Un codec no soportado requiere convertir el video antes de adjuntarlo.

El reproductor funciona sin red con archivos admitidos. Antes de finalizar se puede eliminar el video; en registros finalizados se conserva como evidencia. Los respaldos incluyen el original, metadatos y checksum; la restauración verifica integridad. El modelo mantiene identificador estable y metadatos para una futura sincronización, sin realizar conexiones remotas.

Los videos ocupan espacio y memoria; al guardarse en JSON su representación aumenta de tamaño. Los respaldos grandes requieren memoria suficiente y pueden tardar. Si falla una escritura, se conserva el último estado guardado y se bloquea la actualización. Exportar copias de seguridad fuera del dispositivo y no acumular videos innecesarios.

## Firma y almacenamiento

Firma electrónica manuscrita opcional, mediante dedo, mouse o lápiz táctil. Permite limpiar/repetir, guarda aclaración y fecha/hora, funciona offline y aparece en informes y Excel. No es una firma digital certificada. Se mantiene el espacio para firma en papel. Cambiar el contenido del borrador firmado requiere firmar nuevamente.

Los datos están en este perfil, dispositivo y origen. Mantener la misma URL. No se transfieren automáticamente desde localhost ni entre equipos. La limpieza del navegador, falta de espacio o pérdida del dispositivo pueden borrar almacenamiento; exportar respaldos externos.

## Desarrollo y pruebas

Node.js 22 solo es necesario para desarrollar/compilar: `npm ci`, `npm test`, `npm run build`, `npm run test:e2e`. Las pruebas de navegador usan Edge y Chrome instalados, perfiles temporales y datos ficticios. Los clips de prueba son videos sintéticos de color uniforme.

GitHub Actions prueba y compila antes de publicar únicamente `dist/`. Ver [resultados y límites](PRUEBAS-DEMO.md). No se utilizan Supabase, servicios pagos ni datos reales en esta demo.
