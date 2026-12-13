# Restablecer acceso — 2.0.0-rc.6

La acción de administración se presenta como **Restablecer contraseña**, junto a cada integrante del personal. En pantallas pequeñas la lista se adapta a tarjetas para que las acciones no queden fuera de pantalla. La propia cuenta administrativa mantiene su cambio personal en Mi cuenta para evitar invalidar la sesión desde la que se administra.

## Uso sin SMTP

1. Como Administrador, abrir Gestión de usuarios y localizar a la persona por su correo.
2. Si figura Inactivo, activarla desde Editar permisos. Después pulsar Restablecer contraseña y confirmar.
3. Mostrar o copiar la nueva contraseña temporal desde el diálogo. Solo se entrega una vez, vence en 24 horas y debe compartirse por un canal privado. Al cerrar el diálogo se elimina del DOM; la aplicación no la guarda en almacenamiento local ni permite volver a consultarla.
4. La persona ingresa con su correo y esa última contraseña temporal. Antes de ver datos establece una contraseña diferente de al menos seis caracteres. No hay requisitos de composición ni se envía correo.

El restablecimiento conserva el ID, los roles, las asignaciones de sucursales, las auditorías y las evidencias. El servidor marca el cambio como obligatorio y revoca las sesiones antes de cambiar la contraseña. También quedan invalidados los tokens de renovación. Los JWT antiguos pierden acceso por la comprobación de sesión del servidor. Una contraseña temporal vencida no habilita datos ni permite completar el cambio: se debe emitir otra desde la aplicación.

Los cambios nuevos aclaran el correo duplicado desde administración sin alterar la cuenta existente; el acceso informa una cuenta bloqueada por Auth o demasiados intentos. Para credenciales incorrectas se indica usar la última temporal o solicitar el restablecimiento, sin consultar ni revelar públicamente la existencia de correos. La protección contra intentos y el registro privado se conservan.

## Diagnóstico y verificación

Se consultó el estado de acceso de las cuentas no sintéticas sin modificar sus credenciales ni mostrar sus correos. La Auditor creada más recientemente estaba activa, con correo confirmado, sin bloqueo y con cambio temporal pendiente, sin un ingreso registrado. Esto no permite determinar qué contraseña se utilizó en el intento comunicado. No se intentó recuperar su contraseña ni se restableció automáticamente.

Pasaron 86 pruebas unitarias/SQL y 18 de navegador, incluidas visibilidad móvil de la acción, secreto de una sola entrega, cuenta inactiva y pantalla temporal vencida. Con Supabase real se creó una nueva cuenta sintética y se comprobó el ciclo completo, el vencimiento de 24 horas, el rechazo de duplicados, el cambio obligatorio con seis caracteres, la revocación de dos sesiones y un token de renovación, y la conservación exacta del perfil, permisos, auditoría y bytes de evidencia. Se adelantó el vencimiento solo de esa credencial sintética para comprobar su rechazo; luego se renovó y se completó el cambio. La cuenta de prueba quedó desactivada. No se eliminó ningún dato existente ni se agregaron o repitieron migraciones.

También pasaron cuatro comprobaciones desde la propia aplicación pública en pantalla móvil y con Supabase real: creación y primer cambio obligatorio; restablecimiento visible sin desplazamiento horizontal y entrega única; rechazo de la contraseña anterior y nuevo ingreso con cambio obligatorio; desactivación de la cuenta sintética desde la aplicación. Los 29 archivos HTTPS coinciden con la compilación publicada. La función `capo-admin` está activa en versión 7, con verificación JWT.

Candidata publicada en el [mismo enlace HTTPS](https://aliasjohel.github.io/capo-auditorias-candidata/). Actualizar desde Copias de seguridad → Buscar actualizaciones → Actualizar ahora y verificar **2.0.0-rc.6**. La comprobación física en Android continúa pendiente. Aren no se modificó; no se contrataron servicios.
