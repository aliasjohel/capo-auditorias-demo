# Verificación de CAPO Auditorías v1.2 DEMO

Fecha: 11 de diciembre de 2026.

## Regresión

34 pruebas de lógica aprobadas. Suite de navegador: 24 casos en Edge y dos en Chrome; todos los casos quedaron aprobados después de verificar las correcciones. Incluyen filtros, finalización, equivalencias, antecedentes, pendientes, fotografía, dictado simulado, firma táctil, informes, impresión, Excel e importación. Los tests usan datos ficticios y perfiles temporales.

## Persistencia

IndexedDB, recarga, respaldo/restauración sin duplicados y conflicto entre ventanas comprobados. La actualización compara el estado completo antes/después, incluidos sucursales, configuración, borrador, fotografía y firma, y conserva el caché de otra aplicación simulada.

## Instalación

Chrome con perfiles persistentes temporales: manifiesto válido, iconos disponibles y cero errores de instalabilidad mediante DevTools. Comprobado en Windows y con emulación móvil de Android (agente de usuario, viewport y tacto). Instalación limpia: 51 ejercicios ficticios, cinco sectores, cero sucursales y cero auditorías. La emulación no sustituye la instalación en un teléfono físico.

## Actualización y offline

Service worker real bajo `/capo-auditorias-demo/`: detección automática al recuperar conexión, aviso, «Más tarde», recarga offline y «Actualizar ahora». Conservación exacta del estado completo. Un fallo de escritura simulado bloquea la activación/recarga y conserva la versión guardada. La aplicación y el exportador Excel funcionan sin conexión después de la primera carga.

## Publicación y confidencialidad

Repositorio nuevo, sin historial del proyecto interno. Catálogo ficticio separado, base de datos propia e iconos provisionales conservados. Revisión de archivos a publicar sin planillas originales, respaldos, credenciales, dependencias instaladas, resultados de pruebas ni fotografías del usuario. GitHub Pages recibe únicamente la compilación estática.

## Límites

Pendiente comprobar instalación y permisos de cámara/micrófono en un Android físico. El dictado automatizado se prueba con simulación; la disponibilidad real depende del navegador y puede necesitar internet. Sin autenticación ni sincronización remota. El navegador puede borrar almacenamiento por limpieza o falta de espacio: exportar respaldos externos. Mantener la URL, el dispositivo y el perfil; los datos de localhost no migran automáticamente a Pages. Icono definitivo y checklist operativo público pendientes de autorización.
