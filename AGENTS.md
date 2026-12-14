# CAPO Auditorías: pruebas y datos de Alejandro

- Operar únicamente sobre CAPO. No modificar Aren ni otros proyectos.
- La base `pvbrrjaceohzievqhqjp` es el entorno usado por Alejandro. No crear usuarios, sucursales, controles, auditorías o evidencias ficticias allí para pruebas automáticas.
- Ejecutar pruebas de escritura con PGlite, IndexedDB simulado y rutas de navegador interceptadas. Una prueba sin interceptación de red no debe crear fixtures en el proyecto compartido.
- La antigua provisión de aceptación está retirada y debe permanecer bloqueada para CAPO. No volver a desplegar código que la habilite ni ejecutar los helpers históricos de `_work` que creaban fixtures.
- Para comprobaciones del sitio publicado, usar lecturas y operaciones negativas sin cambios, o cuentas de prueba anteriores cuya procedencia haya sido verificada y cuya retirada esté explícitamente autorizada. No crear reemplazos nuevos.
- La eliminación del personal es lógica: conservar Auth ID, membresía, asignaciones, auditorías, firmas, evidencias y nombres históricos. No eliminar físicamente usuarios ni datos para limpiar la lista.
- Mantener respaldos cifrados y verificar el proyecto antes de cambios remotos. Proteger la cuenta que administra la sesión y al menos un Administrador activo.
- Las bajas de sucursales, sectores y controles usan el RPC de catálogo: `active=false` y `deletedAt`, conservando el registro y sus relaciones. No quitar referencias de auditorías ni recrear identificadores. La confirmación debe verificar los borradores vinculados en el servidor.
- La retirada de auditorías sintéticas es un archivo lógico que conserva payload y objetos de evidencia. Nunca clasificar datos como ficticios solo por su nombre: exigir recibos, eventos de creación concordantes o autorización específica del usuario. Conservar los casos dudosos.
- Solo Administrador elimina auditorías. Una operación rechazada debe separarse o repararse conservando una copia de recuperación, sin bloquear la navegación ni descartar otras operaciones válidas pendientes.
- Las vistas habituales e informes excluyen los identificadores del registro privado de pruebas verificadas. No inferir esa procedencia a partir del nombre ni confiar en un marcador enviado dentro del payload. Los archivos reales se consultan mediante el alcance explícito «Incluir sucursales archivadas»; no recortar los originales guardados para filtrar una vista.
- El desplazamiento horizontal de tablas queda dentro de `.table-scroll`, que también contiene sus etiquetas absolutas accesibles. No corregir desbordamientos ocultando el ancho del documento ni deshabilitando los gestos verticales.
