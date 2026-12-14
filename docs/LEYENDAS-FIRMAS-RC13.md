# Leyendas de firmas: RC13

14/12/2026. Cambio exclusivamente de presentación, solicitado por Alejandro.

Se simplificaron las leyendas en captura y vista previa de firmas, detalle del historial, informes HTML individuales y generales, impresión mediante PDF, PDF descargable y Excel. Las firmas del auditor por sector siguen tituladas **Firma del auditor**, con su sector; la firma de la visita conserva **Firma del encargado**. Se mantiene la identidad de cada firma existente.

Se retiraron las leyendas «firma manuscrita» y «no es una firma digital certificada» de esos flujos, incluidas las descripciones accesibles de las imágenes. Las instrucciones prácticas para dibujar y confirmar siguen disponibles. La aclaración se concentra en **Copias de seguridad → Información sobre firmas → Firma electrónica**, disponible para todos los roles.

No se cambiaron los objetos `sectorSignatures` o `managerSignature`, sus imágenes, nombres, fechas, referencias, hashes, almacenamiento ni validación. Tampoco se modificaron autenticación, permisos, sincronización, funciones o migraciones de Supabase. Los encabezados y el formato del Excel se conservan; solo se simplificó el texto descriptivo de la firma del encargado. No se agregaron firmas ni se reasignaron a otra identidad.

Antes del cambio se conservó una copia del código. Las pruebas de informes verifican que el objeto completo de origen queda idéntico después de generar HTML, Excel y PDF, y que Excel incorpora las mismas imágenes. Las pruebas de navegador revisan captura y detalle sin las leyendas antiguas, además de la sección informativa y su diseño móvil en los tres roles. Todas las escrituras de prueba son locales o interceptadas; no se crean registros ficticios en el entorno compartido.

Validación: 120 pruebas unitarias/Postgres local, 65 pruebas de navegador multiusuario y 34 de regresión de la aplicación anterior, todas aprobadas. Compilación de la candidata completada.
