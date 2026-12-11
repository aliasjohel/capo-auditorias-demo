# CAPO Auditorías v1.2 DEMO

Demostración local e instalable: colores e icono provisional de CAPO, 51 ejercicios ficticios, sin sucursales ni auditorías precargadas. No contiene el checklist operativo interno.

## Instalar sin Node.js

Abrir la URL de GitHub Pages en Chrome con conexión. Esperar la carga completa.

- Windows: menú de Chrome → Transmitir, guardar y compartir → Instalar página como aplicación (el texto puede variar según la versión). También se puede usar el icono de instalación de la barra de direcciones.
- Android: menú de Chrome → Agregar a la pantalla principal → Instalar.
- En la app: Copias de seguridad → Instalar aplicación, si Chrome ofrece la instalación.

Después de la primera carga completa funciona offline. Cámara y permisos dependen del navegador. El dictado puede necesitar internet y enviar audio al proveedor del navegador; la entrada manual permanece disponible.

## Actualizaciones y datos

Se busca una nueva versión al abrir, recuperar conexión, volver a la aplicación y cada minuto mientras esté abierta. El aviso permite **Actualizar ahora** o **Más tarde**. Antes de recargar se espera el guardado; si falla, se bloquea la recarga. Actualizar cambia únicamente los archivos de la app y su caché; mantiene IndexedDB, fotografías, borradores y auditorías. La descarga verifica SHA-256 de cada archivo: si GitHub aún está propagando la publicación o falta un archivo, la versión incompleta se rechaza y se vuelve a comprobar más adelante.

La base `capo-auditorias-demo` está separada de la instalación local anterior. Mantener siempre la misma URL, cuenta de navegador y dispositivo. Los datos no se transfieren automáticamente desde localhost ni entre dispositivos. Exportar/restaurar respaldos manualmente solo con datos ficticios en esta demo.

El navegador puede eliminar almacenamiento por limpieza, falta de espacio o desinstalación con borrado de datos. Exportar copias de seguridad regularmente y guardarlas fuera del dispositivo. El programa nunca publica esos respaldos.

## Desarrollo y publicación

Node.js 22 solo es necesario para desarrollar/compilar. `npm ci`, `npm test`, `npm run build`, `npm run test:e2e`. Las pruebas de navegador usan Edge y Chrome instalados, perfiles temporales y datos ficticios.

El workflow de GitHub Actions publica exclusivamente `dist/` mediante GitHub Pages después de los tests de lógica. Configurar Pages con origen GitHub Actions. Las rutas relativas permiten servir la aplicación bajo el nombre del repositorio. Cada compilación genera un service worker con huella del contenido.

No hay servicios pagos, Supabase, autenticación, roles ni sincronización remota. GitHub sirve los archivos públicos y recibe las solicitudes de descarga; las auditorías se guardan solo en el navegador. Usar exclusivamente datos ficticios. El icono definitivo está pendiente.
