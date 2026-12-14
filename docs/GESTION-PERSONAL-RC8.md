# Gestión de personal — candidata 2.0.0-rc.8

Publicado el 13/12/2026 (Buenos Aires) en [el mismo enlace HTTPS de CAPO](https://aliasjohel.github.io/capo-auditorias-candidata/). Sigue siendo una candidata de prueba.

## Uso

Gestión de usuarios continúa disponible exclusivamente para Administradores. El buscador encuentra nombre, apellido y correo sin distinguir mayúsculas o acentos; admite varias palabras. El filtro inicial es **Activos**. También están **Desactivados**, **Eliminados** y **Todos**.

Cada usuario del personal conserva **Editar usuario**, **Restablecer contraseña** y **Desactivar/Reactivar usuario**. **Eliminar usuario** requiere confirmación con nombre, correo y explicación de conservación del historial. Desactivar permite reactivar; eliminar constituye una baja definitiva del acceso y deja la identidad consultable en Eliminados. No se reutiliza el correo de una identidad eliminada.

La cuenta propia muestra una indicación de protección y mantiene Mi cuenta para su contraseña. El servidor impide cambios administrativos sobre la propia cuenta; una protección transaccional de PostgreSQL también impide eliminar, desactivar o degradar al último Administrador activo. Las operaciones simultáneas se serializan mediante un bloqueo transaccional.

## Conservación y seguridad

La baja guarda `deleted_at` y `deleted_by`, desactiva la membresía, revoca las sesiones y bloquea el ingreso en Auth. Se conservan Auth ID, nombre histórico, asignaciones, auditorías, firmas y evidencias. RLS comprueba membresía y sesión vigente; un JWT anterior a la eliminación tampoco recupera datos. No se llama a Auth.deleteUser ni se borran objetos del almacenamiento.

Si el bloqueo Auth no se confirma después de la baja en la base, la operación informa el resultado parcial. La cuenta sigue sin acceso a los datos y aparece **Completar revocación** en Eliminados, para reintentar sin duplicar el evento ni recrear la identidad.

Se retiraron lógicamente **20 cuentas sintéticas**. Se verificaron contra recibos DPAPI con UUID/correo o contra el dominio reservado `.test`, el nombre exacto emitido por el script y la coincidencia del momento de creación. Se conservaron las tres cuentas sin procedencia de prueba comprobada y el Administrador técnico necesario para mantener el acceso. Ningún usuario se clasificó por contener solamente la palabra Aceptación.

Antes de los cambios se guardaron respaldo cifrado del inventario, permisos y registros, una línea base cifrada de integridad y un archivo del código anterior. La comparación posterior verificó igualdad de todos los registros, referencias y metadatos de objetos de evidencia, permisos por sucursal y membresías conservadas. Las 20 identidades retiradas quedaron bloqueadas en Auth y sin sesiones.

La provisión histórica de aceptación está retirada para el proyecto compartido. Las altas `.test` se rechazan antes de crear credenciales. Las pruebas de escritura usan PGlite y rutas interceptadas con una clave de prueba; AGENTS.md prohíbe nuevos fixtures alojados en el entorno de Alejandro. Las comprobaciones publicadas de esta entrega usaron exclusivamente cuentas sintéticas anteriores cuya baja estaba autorizada.

## Verificación

- 99 pruebas unitarias y SQL, incluidas conservación histórica, permisos RPC, eliminación repetida, protección propia y del último administrador, bloqueo de reactivación de eliminados y búsqueda por estados.
- 23 pruebas de navegador multiusuario, con búsqueda, cancelación/confirmación y filtros a 1440 y 393 píxeles; conserva edición, temporales, desactivación, reactivación, firmas y Resolución.
- 34 pruebas de regresión de las funcionalidades anteriores, incluidos importación, cronograma, borradores, informes Excel/PDF, evidencias, respaldos e instalación.
- Seis comprobaciones completas con Supabase real y la página publicada: PC y móvil táctil emulado; Administrador y Auditor independientes; rechazo de administración por Auditor, cuenta propia y alta ficticia; baja desde ambos tamaños; rechazo de JWT, renovación e ingreso del Auditor eliminado; limpieza e integridad final.
- 29 archivos publicados coinciden por SHA-256 con la compilación probada. HTTPS activo. Función capo-admin con verificación JWT; migración nueva `capo_user_retirement` aplicada una sola vez.
- Sin nuevos avisos de seguridad. Persisten los avisos previos sobre tablas privadas sin políticas de acceso deliberadamente cerrado y comprobación de contraseñas filtradas deshabilitada; no se contrataron servicios.

Los resultados sin datos personales están en [rc8-resultados.json](rc8-resultados.json). Las capturas locales de filas sintéticas permitieron comprobar visualmente los botones en PC y móvil. El usuario confirmó previamente inicio de sesión y restablecimiento en Android físico; queda la aceptación de los controles nuevos de RC8 en ese dispositivo. El SMTP sigue pendiente y no bloquea las funciones manuales. Aren no fue modificado.

Para actualizar la aplicación instalada: **Copias de seguridad → Buscar actualizaciones**, aceptar la actualización cuando esté sincronizada y comprobar **2.0.0-rc.8** en el pie. No borrar datos ni reinstalar.
