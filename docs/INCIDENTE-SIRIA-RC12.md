# Incidente de sincronización: diagnóstico con la copia local

14/12/2026. Candidata RC12, sin cambios de esquema ni escrituras sobre auditorías o evidencias en Supabase.

## Causa comprobada

La copia de recuperación recibida pasa la validación de formato, cuenta, proyecto, checksum y cola. Contiene una sola operación: **eliminar la auditoría**, con `deleted=true` y revisión esperada 1. Su payload coincide exactamente con el recibo de la revisión inicial 1; no contiene nuevas fotos, observaciones, resoluciones o firmas. Los otros registros visibles del workspace coinciden con sus bases: no se detectaron cambios adicionales sin cola.

La solicitud pertenece a la cuenta Administrador; la auditoría compartida fue creada y completada por una cuenta Auditor diferente. La cola se generó a las 10:50:16 y recibió el conflicto a las 11:53:33 (Argentina). Entretanto el servidor conservó la auditoría finalizada y sus cambios de Resolución, revisión 52, actualizada a las 11:45:49.

**Es un conflicto real entre una eliminación basada en un borrador antiguo y una auditoría que siguió modificándose.** CAS hizo lo correcto: no aplicó la eliminación obsoleta. La copia por sí sola no permite saber si alguien pulsó Eliminar o si intervino una vista desactualizada; no hay un registro de interacción que permita atribuir ese origen. No se clasifica como pérdida de la auditoría ni como fallo del guardado de fotografías.

Los fallos generales de recibos tardíos reproducidos y corregidos en RC11 no explican por sí solos esta solicitud de eliminación.

## Datos protegidos y recuperación verificada

- El servidor sigue en revisión 52 y estado finalizado.
- La copia incluye los originales de 12 fotos y la firma del encargado en la versión compartida del conflicto. Los 13 archivos, 3.455.471 bytes, reproducen exactamente las referencias, SHA-256 y tamaños del payload actual del servidor. No contiene videos nuevos pendientes en esa operación.
- Se conservó una copia DPAPI del archivo recibido, además del registro, recibos y metadatos remotos ya resguardados. No se incorporaron datos reales ni originales a Git ni a las fixtures automáticas.
- Con la copia real, en IndexedDB simulado y sin acceso de escritura remota, elegir la versión compartida deja 0 pendientes y 0 conflictos, recupera la auditoría finalizada y conserva íntegra la eliminación original y ambas versiones en el historial de recuperación. El payload recuperado coincide con el servidor.

La elección adecuada para conservar esta auditoría es **Revisar conflictos → Conservar versión compartida**. Cancela la solicitud local de eliminación; no reemplaza la auditoría remota. Esa elección debe ejecutarse en la ventana que tiene la cola. El archivo recibido permite verificarla, pero no permite modificar a distancia el IndexedDB de esa computadora. No se afirma que el indicador de esa PC ya esté limpio sin comprobarlo allí.

## Mejora de la candidata

La pantalla de conflictos ahora identifica si lo pendiente es **eliminar** o **guardar**, muestra la revisión de origen, el estado y revisión compartidos, y el número de fotos, videos y firmas. Una eliminación ya no se presenta como el ambiguo «Conservar mi versión»: su acción se llama **Mantener solicitud de eliminación**, con confirmación específica. La opción se oculta cuando el rol actual no puede ejecutar la operación.

**Conservar versión compartida** mantiene su nombre y, ante una eliminación pendiente, confirma expresamente que se cancelará esa solicitud. Antes de cualquiera de las elecciones se descarga una copia de recuperación completa y reciente; las versiones y operaciones también quedan conservadas localmente. Se mantienen RLS, CAS y las validaciones del servidor. No hay elección, fusión ni sobrescritura automática de versiones diferentes.

## Pruebas

La reproducción local con el archivo recibido es independiente de las pruebas sintéticas. Las pruebas nuevas de navegador reproducen una solicitud de eliminación basada en revisión 1 y una finalización de otra cuenta en revisión 52, tanto a 393 como a 1440 píxeles. Comprueban los mensajes, la confirmación, la descarga de originales, el resultado sin pendientes, la conservación de las copias y **cero llamadas de escritura** al RPC durante la elección compartida.

La comprobación física final es ver **Sincronizado · 0 pendiente(s)** y la auditoría finalizada en el historial de la computadora afectada. SMTP permanece pendiente; no interviene en esta recuperación.

Validación de RC12: 120 pruebas unitarias/Postgres local, 65 escenarios multiusuario de navegador y 34 pruebas de la aplicación anterior. En el recorrido de Dirección a 360 píxeles, una edición de formato en el archivo fuente activó una recarga de Vite durante la medición; los otros 64 escenarios pasaron. Se repitió ese recorrido dos veces sin editar fuentes y ambos pasaron. Compilación final completada después de esa repetición.

RC12 publicada en [el mismo enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/), commit de distribución `28975c201f8bd7f9c00cbed2439bb68adb01e7f9`. Los 29 archivos coinciden por SHA-256 con la compilación final. Se verificaron navegación, filtros, catálogos, personal y cuenta desde la página publicada a 393 y 1280 píxeles emulados con una cuenta técnica existente; las escrituras de negocio estaban bloqueadas en esa prueba. La consulta final mantiene SIRIA en revisión 52, `completed`, `deleted=false`, y no hay recibo de éxito de la solicitud antigua de eliminación.
