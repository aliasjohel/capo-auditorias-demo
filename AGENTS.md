# CAPO Auditorías: pruebas y datos de Alejandro

- Operar únicamente sobre CAPO. No modificar Aren ni otros proyectos.
- La base `pvbrrjaceohzievqhqjp` es el entorno usado por Alejandro. No crear usuarios, sucursales, controles, auditorías o evidencias ficticias allí para pruebas automáticas.
- Ejecutar pruebas de escritura con PGlite, IndexedDB simulado y rutas de navegador interceptadas. Una prueba sin interceptación de red no debe crear fixtures en el proyecto compartido.
- La antigua provisión de aceptación está retirada y debe permanecer bloqueada para CAPO. No volver a desplegar código que la habilite ni ejecutar los helpers históricos de `_work` que creaban fixtures.
- Para comprobaciones del sitio publicado, usar lecturas y operaciones negativas sin cambios, o cuentas de prueba anteriores cuya procedencia haya sido verificada y cuya retirada esté explícitamente autorizada. No crear reemplazos nuevos.
- La eliminación del personal es lógica: conservar Auth ID, membresía, asignaciones, auditorías, firmas, evidencias y nombres históricos. No eliminar físicamente usuarios ni datos para limpiar la lista.
- Mantener respaldos cifrados y verificar el proyecto antes de cambios remotos. Proteger la cuenta que administra la sesión y al menos un Administrador activo.
