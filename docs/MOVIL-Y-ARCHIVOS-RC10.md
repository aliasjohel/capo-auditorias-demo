# Diseño móvil y visibilidad de archivos — candidata 2.0.0-rc.10

Actualización candidata en [el mismo enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/). Continúa como candidata; no modifica Aren ni el servicio de correo.

## Causas del desbordamiento

Se reprodujo al completarse la carga de las auditorías de Inicio. La cuadrícula móvil usaba un mínimo de tamaño determinado por el contenido de la tabla: en una prueba de 393 px, las tarjetas extendían la página hasta 734 px. Se cambió la columna a `minmax(0,1fr)`, manteniendo el contenido ancho dentro del componente de tabla.

Había además una etiqueta accesible `.sr-only`, posicionada de forma absoluta, cuyo bloque de referencia era la página en vez del contenedor de la tabla. Aunque la etiqueta fuese visualmente invisible, su posición fuera de la pantalla aumentaba el ancho desplazable del documento. Con la columna ya corregida, una prueba aislada de 320 px todavía medía 640 px de documento y una tabla interna de 716 px. Al establecer `.table-scroll` como bloque de referencia, el documento quedó en 320 px y la tabla conservó sus 716 px desplazables internamente.

No se ocultó el desbordamiento del documento con `overflow-x:hidden` ni se deshabilitaron gestos. Las etiquetas accesibles siguen disponibles. También se corrigió el ajuste de nombres largos válidos en borradores, encabezados de diálogos e informes, y el tamaño mínimo de campos móviles. El encabezado móvil puede envolver el título completo, sin recortarlo con puntos suspensivos. En las tarjetas de Configuración se quitó además el `nowrap` heredado de los títulos de tabla, que impedía partir nombres oficiales largos. El escritorio conserva su distribución de columnas.

## Vistas habituales e historial real

La retirada anterior conservaba referencias de catálogo que los filtros históricos seguían enumerando. Se separó la procedencia ficticia del contenido histórico, con un registro privado de **30 identificadores ya verificados**: los 18 elementos de catálogo y las 12 auditorías sintéticas identificadas en RC9. No se clasificó información adicional por contener un nombre como Aceptación o RC7.

El registro no permite lectura o escritura directa por clientes. Un RPC de solo lectura devuelve únicamente identificadores que la sesión activa puede consultar, respetando las mismas sucursales y permisos de los registros originales. La aplicación incorpora esa procedencia al sincronizar y la conserva por cuenta para la consulta offline. Un campo `testData` enviado dentro de un payload no puede sustituir el registro del servidor.

- Inicio excluye datos de prueba de las últimas visitas y estadísticas; cuenta las sucursales reales activas.
- Iniciar control ofrece sucursales, sectores y puntos disponibles, sin los identificadores de prueba retirados.
- Auditorías en curso excluye pruebas; permite solicitar expresamente los borradores de sucursales reales archivadas.
- Cronograma e historial e Informes muestran **Incluir sucursales archivadas (historial real)**. Está desmarcado inicialmente. Al activarlo aparecen las sucursales reales desactivadas o eliminadas, y sus sectores/controles históricos; los ficticios permanecen excluidos.
- Se limpian las selecciones obsoletas cuando un elemento deja de estar disponible tras sincronizar, para que un filtro invisible no siga restringiendo los resultados.
- Excel, PDF, detalle y estadísticas usan la misma proyección de registros y controles. Se excluyen los controles y firmas de sectores de prueba sin modificar el payload guardado.
- Configuración mantiene los estados y la consulta explícita de eliminados. Los selectores operativos no ofrecen catálogos ficticios retirados. Gestión de usuarios conserva su filtro inicial de activos; las asignaciones históricas ocultas se preservan al editar permisos.

Las identidades originales de empleados reales siguen en sus auditorías aunque la cuenta se desactive o elimine. No se confunde una identidad histórica con una cuenta disponible para nuevas operaciones. Los respaldos completos conservan los archivos y registros originales para recuperación; no son informes filtrados.

Se realizó un nuevo respaldo cifrado antes del registro de procedencia y se verificó después la igualdad de todos los registros de negocio, usuarios, permisos y objetos de evidencia. No se borraron ni reescribieron las auditorías históricas ni el checklist oficial de 104 puntos.

## Verificación

Pasaron 106 pruebas unitarias/SQL, 54 casos de navegador multiusuario y 34 pruebas de regresión. Los ajustes posteriores se volvieron a comprobar con las pruebas de diseño, sincronización, archivos y nombres largos correspondientes. La compilación publicada pasó seis recorridos reales de lectura y gestos en navegador móvil emulado, con los tres roles cubiertos por la matriz aislada. No se probaron cuentas físicas de personal ni se crearon usuarios de reemplazo.

Los resultados finales, publicación e integridad se registran en [rc10-resultados.json](rc10-resultados.json).

Las pruebas de diseño recorren Inicio cargado, menú, ingreso, nuevo control, borradores, checklist, firma, revisión final, historial, detalle, informes, respaldos, los tres catálogos, sus formularios y Gestión de usuarios, Mi cuenta y cambio de contraseña, según los permisos de cada rol. Cubren Administrador, Auditor y Dirección a 320, 360, 393, 412, 568 y 768 px, texto al 125% en los tamaños estrechos, nombres largos válidos y escritorio a 1280 y 1920 px. Comprueban el ancho del documento, los controles visibles, el desplazamiento vertical y el desplazamiento interno de tablas.

Las pruebas de archivo comprueban el alcance explícito para historia real, exclusión permanente de pruebas, contenido de Excel/HTML usado por PDF, conservación de originales y recepción de la procedencia al sincronizar y volver a leer la copia local sin conexión. Las pruebas de SQL verifican permisos por sucursal y que los clientes no puedan escribir el registro privado.

Se mantienen las pruebas de regresión de importación Excel, cronograma, borradores, firmas, resolución, fotografías/videos, dictado, informes, respaldos, actualización y cambio de cuenta. Las pruebas publicadas son de lectura y gestos; no crean fixtures ni modifican datos empresariales. La comprobación del navegador móvil es emulada y no se presenta como prueba de Android físico.

Para actualizar, usar **Copias de seguridad → Buscar actualizaciones** y comprobar **2.0.0-rc.10** en el pie. No borrar datos ni reinstalar. Después de sincronizar, los filtros usan el registro actualizado de procedencia.
