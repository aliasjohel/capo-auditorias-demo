# Configuración y navegación móvil — candidata 2.0.0-rc.9

Publicado el 13/12/2026 (Buenos Aires) en [el mismo HTTPS de CAPO](https://aliasjohel.github.io/capo-auditorias-candidata/). Es una candidata de prueba; no cambia SMTP, contraseñas ni Aren.

## Configuración

Sucursales, Sectores y Puntos de control tienen búsqueda y filtros **Activos** (inicial), **Desactivados**, **Eliminados** y **Todos**. Se mantienen Editar y Activar/Desactivar; se agrega Eliminar con confirmación. Las filas se presentan como tarjetas en celular.

La eliminación exige conexión, rol Administrador vigente y ausencia de cambios pendientes o conflictos. El servidor consulta cuántas auditorías en curso están vinculadas; el diálogo muestra la advertencia y permite cancelar. Al confirmar vuelve a comprobar revisión y cantidad de borradores bajo un bloqueo transaccional. Si cambió el elemento o el impacto, exige revisar y confirmar nuevamente. El RPC y las escrituras existentes mantienen las validaciones de sesión y rol del servidor.

La baja guarda `active=false`, `deletedAt` y `deletedBy`. El registro permanece disponible para las referencias y filtros históricos; no se borran relaciones, auditorías ni evidencias. No se pueden editar o reactivar elementos eliminados, ni saltar la confirmación mediante el RPC genérico. No hay bajas en cascada.

Las auditorías iniciadas conservan su copia y pueden continuarse. La interfaz y el servidor impiden iniciar nuevas auditorías con sucursales eliminadas o con controles/sectores desactivados o eliminados. Un borrador creado offline antes de un cambio que impida su alta no se descarta: el rechazo conserva su contenido en recuperación y explica que debe revisarse el catálogo.

Las bajas son actualizaciones lógicas que se transmiten por [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes), además de la lectura completa autorizada al sincronizar. Se comprobó en dos sesiones publicadas independientes que el celular recibió la baja hecha en PC sin recarga.

## Error Android reproducido y corregido

Antes del cambio se reprodujo el caso en un entorno local aislado: Auditor veía el icono de eliminación de un borrador ajeno; la confirmación lo quitaba de la vista en memoria y el guardado lo rechazaba. La promesa de guardado quedaba rechazada y los intentos posteriores de navegar volvían a esperar ese error. La reproducción está registrada en [rc9-reproduccion-previa.json](rc9-reproduccion-previa.json).

Ahora solo Administrador ve y ejecuta la eliminación de borradores, con protección adicional en PostgreSQL incluso para la auditoría propia de un Auditor. Auditor puede continuar sus propios borradores; los ajenos muestran Ver detalle. Dirección conserva lectura. Los botones de resolución histórica también respetan el autor y el rol, y las acciones vuelven a validar permisos antes de modificar el estado en memoria.

Si los permisos cambian con un formulario abierto, un rechazo local repara solamente los registros no autorizados y conserva la operación fallida en una copia de recuperación. Los cambios válidos del mismo guardado pueden continuar. La promesa rechazada no bloquea la navegación. Los errores de almacenamiento y los conflictos reales siguen exigiendo revisión, para no ocultar pérdida de guardado.

Un rechazo definitivo de permisos del servidor se separa de la cola, con sus versiones originales y operaciones relacionadas conservadas en recuperación. Las operaciones válidas de otros registros siguen enviándose. Una sesión revocada mantiene la protección de acceso y su cola separada. **Revisar conflictos** permite consultar los motivos y abrir la recuperación.

## Limpieza verificada

Se retiraron lógicamente **18 elementos**: cuatro sucursales (incluida Emilio Luque, autorizada expresamente), siete sectores y siete controles de prueba. Se identificaron por recibos cifrados con UUID o por la coincidencia del payload inicial exacto del script, el autor administrativo, el sector/control emparejado y el momento de creación. No se clasificaron solo por el nombre.

Se archivaron **12 auditorías sintéticas de aceptación**, conservando sus registros, payloads y archivos originales. La procedencia se contrastó con recibos o con el creador sintético previamente verificado y los marcadores exactos de las pruebas. Se conservaron dos auditorías manuales de origen dudoso, además de las dos auditorías reales finalizadas. No se retiraron por usar una sucursal de prueba o por el nombre de una cuenta técnica.

La auditoría de **106 controles** tenía **104 puntos del checklist importado y dos controles sintéticos RC7**, con 106 identificadores diferentes. Los 104 oficiales tienen fuente de importación; no hay duplicados de nombre dentro de un mismo sector. No se fusionaron nombres repetidos entre sectores ni se recortó el contenido de auditorías anteriores. La auditoría sintética quedó archivada con sus 106 controles originales.

Se guardaron respaldos cifrados de registros, catálogo, usuarios, permisos y metadatos de evidencia, y un archivo del código previo. La verificación posterior confirmó: mismo número total de registros, contenido idéntico de todas las auditorías, catálogo preservado íntegro, 104 controles oficiales sin cambios, mismos objetos de evidencia, membresías y permisos por sucursal. No se borraron físicamente registros u objetos.

Las altas de catálogos con marcadores reservados de los antiguos scripts de aceptación ahora se rechazan. Continúan retiradas la provisión histórica de usuarios y las altas `.test`; las pruebas de escritura siguen aisladas con PGlite, IndexedDB simulado y rutas de red interceptadas. Las comprobaciones publicadas no crearon fixtures nuevos.

## Pruebas y límites

- 104 pruebas unitarias y SQL: catálogo, CAS, borradores, permisos, conservación, rechazo de resurrección y archivo de auditorías reservado a Administrador; reparación local y separación de operaciones rechazadas sin frenar otras auditorías.
- 28 pruebas de navegador multiusuario, incluyendo navegación móvil tras rechazo para Administrador, Auditor y Dirección, formulario con permiso revocado, búsqueda/estados y eliminación con confirmación en 1440 y 393 píxeles.
- 34 pruebas de regresión de las funciones anteriores: importación, cronograma, borradores, historial, firmas, resolución, Excel/PDF, evidencias, respaldos e instalación.
- Siete comprobaciones completas en HTTPS con Supabase real y sesiones independientes PC/móvil táctil emulado: catálogo, advertencias, cancelación, eliminación, sincronización, archivo administrativo y vistas finales. Dos comprobaciones adicionales del servidor rechazan acceso anónimo y una cuenta autenticada sin membresía.
- 29 archivos publicados coinciden por SHA-256 con la compilación. Migración nueva `capo_catalog_retirement` aplicada una sola vez; las anteriores no se repitieron. Sin nuevos avisos del asesor de seguridad; continúan los avisos previos documentados en RC8.

Los resultados están en [rc9-resultados.json](rc9-resultados.json). Se inspeccionaron visualmente las capturas de las filas publicadas. Queda la aceptación de estas correcciones nuevas en Android físico; no se presenta la emulación como prueba física.

Para actualizar: con conexión, usar **Copias de seguridad → Buscar actualizaciones** y comprobar **2.0.0-rc.9** en el pie. Si una ventana de RC8 ya quedó bloqueada por el error antiguo, volver a abrir CAPO permite recuperar el estado persistido de la cuenta y actualizar. No desinstalar ni borrar los datos del navegador.
