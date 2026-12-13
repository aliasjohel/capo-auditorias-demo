# Contraseñas personales — RC5

La candidata **2.0.0-rc.5** reduce el mínimo a **6 caracteres**, el mínimo admitido por Supabase hospedado. No exige mayúsculas, números, símbolos ni combinaciones. El máximo continúa en 128 caracteres. La política se aplica en los formularios, la validación de recuperación, los dos flujos de la función `capo-admin` y la configuración de Supabase Auth.

Se conserva el cambio obligatorio de la contraseña temporal antes de acceder a datos, su vencimiento, la comprobación de la contraseña actual desde Mi cuenta y la separación de datos y permisos por usuario. El registro público permanece cerrado. Los límites de intentos de Supabase no cambiaron; `rate_limit_verify` continúa en 30. No se agregó un bloqueo permanente de usuarios ni se aumentaron las cuotas de acceso.

Se respaldaron el código y la configuración Auth (esta última cifrada mediante DPAPI) antes del cambio. No se repitieron ni agregaron migraciones, ni se modificaron contraseñas de cuentas existentes. Aren permanece intacto.

Pruebas de esta actualización: 83 unitarias/SQL y 17 de navegador satisfactorias. Se verificó en la interfaz el rechazo de cinco caracteres y la aceptación de seis tanto para el cambio temporal como para Mi cuenta. En Supabase real se verificaron seis casos: bloqueo temporal y rechazo de cinco por la función, rechazo de cinco por Auth, primer cambio con seis minúsculas, cambio personal con seis dígitos conservando permisos, aceptación de seis mayúsculas sin mezclas y acceso de cuentas existentes de los tres roles. Se usó una cuenta sintética nueva que quedó desactivada al finalizar; sus credenciales permanecen cifradas.

Publicación en el [mismo enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/). En una instalación existente, usar **Copias de seguridad → Buscar actualizaciones → Actualizar ahora** y comprobar **2.0.0-rc.5**. La comprobación en Android físico y SMTP siguen pendientes; no es una versión definitiva.
