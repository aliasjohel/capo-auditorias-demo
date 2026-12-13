# Mi cuenta y cambio de usuario — RC4

Candidata **2.0.0-rc.4**, publicada en el mismo [enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/). No es la versión definitiva.

Administrador, Auditor y Dirección disponen de **Mi cuenta** en el menú lateral y del icono superior también en pantallas pequeñas. Allí se muestran nombre, correo y rol, y se ofrecen Cambiar contraseña y Cerrar sesión.

El cambio de contraseña exige la contraseña actual, una nueva de 12 a 128 caracteres y su confirmación. El servidor verifica la identidad y la contraseña actual, permite modificar únicamente la propia cuenta y vuelve a comprobar el acceso vigente. La aplicación inicia una sesión nueva con la misma identidad y permisos. No depende de SMTP.

Antes de cerrar sesión o cambiar contraseña se guarda la edición actual, se intenta sincronizar, se espera la finalización de las operaciones en curso y se comprueba la cola final. Los cambios pendientes o conflictos bloquean la operación y permanecen en la cuenta original. Un error de cierre no borra los datos ni simula un cierre exitoso.

Cada cuenta conserva su base local por proyecto e identidad. El cliente vincula las solicitudes al usuario del espacio abierto; una sesión cambiada desde otra pestaña bloquea ese espacio hasta verificar la cuenta. Las comprobaciones de JWT, permisos y RLS del servidor se mantienen.

Durante la prueba pública se corrigió además la descarga innecesaria de evidencia de registros archivados: los tombstones se conservan sin intentar descargar archivos cuyo acceso está correctamente restringido. No se ampliaron permisos de Storage.

## Verificación

- 82 pruebas unitarias y SQL; 34 regresiones de interfaz anterior; 17 pruebas de navegador multiusuario.
- Supabase real: rechazo de contraseña actual incorrecta, cambio propio sin aceptar otro destinatario y acceso nuevo con los mismos permisos. Cuenta sintética desactivada al terminar; contraseñas de las cuentas de prueba originales sin cambios.
- HTTPS real con pantalla móvil: cierre de Auditor, cambio a Dirección, cierre de Administrador, bases locales separadas con colas vacías y cambio de sesión desde otra pestaña: cinco comprobaciones satisfactorias.
- Los 29 archivos servidos coinciden con la compilación publicada. Función `capo-admin` versión 5; ninguna migración nueva o repetida en esta corrección.

## Actualización y prueba física pendiente

En la aplicación instalada: **Copias de seguridad → Buscar actualizaciones → Actualizar ahora**. Comprobar que figure **2.0.0-rc.4**. En Android, abrir el menú lateral, entrar en Mi cuenta, cerrar sesión e ingresar con otro usuario; comprobar nombre, rol y sucursales. Probar también que una edición sin conexión impide cerrar sesión hasta sincronizarla y que los datos vuelven a aparecer al ingresar con su propietario.

Las pruebas móviles automatizadas no sustituyen esta comprobación en Android físico. SMTP y la aceptación final siguen pendientes. Se conserva la identidad de instalación, las bases y los avances actuales. Aren no se modificó y no se contrataron servicios.
