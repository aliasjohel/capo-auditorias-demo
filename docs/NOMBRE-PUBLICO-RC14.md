# Nombre público: RC14

14/12/2026. La presentación utiliza **CAPO Auditorías**, sin «Demo», número de versión ni canal de publicación como parte del nombre.

Se unificaron el título de la ventana, los metadatos HTML de aplicación, nombre y nombre corto del manifiesto, acceso, encabezados, banner y pie habitual, informes individuales y generales, encabezado y pie del PDF, propiedades del PDF y Excel, nombres de descarga y presentación de los informes compartidos. Se conserva el contenido de auditorías, fotografías, videos y firmas. No se sustituyen palabras dentro de datos históricos ni se cambian referencias de evidencias.

La versión `2.0.0-rc.14` y la condición de candidata permanecen en `candidate-release.json` (`definitive=false`) y en los atributos técnicos `data-release` y `data-candidate` del pie, sin mostrarlas como nombre del producto. La documentación y el historial Git siguen identificando la candidata.

## Identidad instalada y datos

El manifiesto conserva **`/capo-auditorias-candidata/`**, su ubicación, alcance y URL inicial. Se conservan los iconos y sus bytes. Los nombres técnicos antiguos de recursos, clases CSS, cachés o bases IndexedDB se mantienen para no romper instalaciones, sesiones ni datos pendientes. No se modificaron Supabase, autenticación, permisos, colas, migraciones, datos existentes ni Aren. En los validadores de límites solo se quitaron referencias al canal en el mensaje mostrado; las condiciones no cambian.

La plataforma administra la actualización del nombre de una aplicación ya instalada. Si Chrome ofrece **Revisar actualización de la aplicación**, aceptar el nombre **CAPO Auditorías**; no hace falta cambiar el enlace ni borrar datos. Chrome separa los cambios de nombre e icono para que el usuario pueda revisarlos: [documentación de Chrome](https://developer.chrome.com/blog/improvements-to-web-app-updates?hl=en).

Se conservó una copia del código anterior. Las pruebas verifican nombre público, metadatos técnicos separados, identidad e iconos estables, títulos de informes, propiedades de PDF/Excel, descarga e impresión, actualización y conservación de datos, además de la navegación de los tres roles.

Validación: 120 pruebas unitarias/Postgres local, 65 escenarios multiusuario y 34 pruebas de regresión. El escenario de acceso se actualizó para esperar el nuevo nombre en lugar del encabezado anterior y pasó al repetirse. La regresión compilada se ejecutó tras `npm run build`, porque el servidor de vista previa sirve `dist`, no el código fuente; así se comprobaron los nombres y descargas de la compilación actual. La candidata conserva `name` y `short_name` iguales a CAPO Auditorías y la identificación interna de RC14 sin marcarla como definitiva.

RC14 publicada en [el mismo enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/), commit de distribución `0dccc82efbe027bf1e9a96eb4c0d0cc44e44cc89`. Los 29 archivos coinciden por SHA-256 con la compilación. En el sitio publicado se verificaron título, manifiesto, nombre corto, identidad estable, versión interna, encabezados de detalle e informe y navegación a 393 y 1280 píxeles emulados. El primer recorrido perdió una pulsación de navegación; el recorrido con la espera de estabilidad de `locator.tap()` completó ambas resoluciones sin modificar la aplicación. Las escrituras de negocio estuvieron bloqueadas durante esas lecturas; no se crearon datos ficticios. La confirmación del nombre en el lanzador de un Android físico depende de aceptar la actualización que ofrezca Chrome.
