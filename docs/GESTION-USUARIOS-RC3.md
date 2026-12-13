# CAPO 2.0.0-rc.3 · Gestión de usuarios

Candidata en https://aliasjohel.github.io/capo-auditorias-candidata/ . Acceso desde el menú lateral, **debajo de Configuración**, exclusivamente para Administradores. El icono AU abre Mi cuenta y permite cerrar sesión. Se mantienen las pantallas y funciones anteriores, incluida la corrección RC2 de firma/finalización.

## Operación desde CAPO

1. Entrar como Administrador y abrir **Gestión de usuarios → Crear usuario**.
2. Completar nombre, apellido y correo. Elegir Administrador, Auditor o Dirección.
3. Para Auditor/Dirección seleccionar una o varias sucursales, o **Seleccionar todas las sucursales actuales**. Los permisos de consulta, realización de auditorías e informes se muestran por sucursal. Administrador tiene acceso a todas por su rol. Una sucursal futura debe asignarse a Auditor/Dirección explícitamente.
4. Crear el usuario. Se muestra una contraseña temporal **una sola vez**, con opción de mostrar/copiar. Entregarla privadamente. No se envía correo y la contraseña no se guarda en el navegador ni se vuelve a mostrar en la lista.
5. La persona entra con correo y contraseña temporal. Antes de acceder a datos debe establecer una contraseña diferente, de 12 a 128 caracteres. Después se inicia una sesión nueva automáticamente.

**Editar permisos** permite cambiar nombre, apellido, rol, sucursales y estado activo/inactivo. El correo se fija al crear la identidad. **Generar contraseña temporal** renueva una credencial perdida e invalida las sesiones anteriores. Para una cuenta desactivada, activarla antes de generar una temporal. No hay eliminación de cuentas: se conserva el historial.

La propia cuenta se identifica como **Tu cuenta**; no permite cambiar sus permisos ni generar una temporal propia desde administración. Esto evita bloquear por accidente la cuenta que está administrando. Las operaciones administrativas requieren conexión; no se encolan offline. **Actualizar lista** consulta el estado vigente del servidor.

Los estados distinguen Activo, Inactivo, Cambio de contraseña pendiente, Temporal vencida y Bloqueado en Auth. Se muestran correo, rol, sucursales y último acceso registrado.

## Protección en servidor

- `capo-admin` mantiene JWT obligatorio, usuario verificado, sesión vigente, rol Administrador activo, proyecto y origen fijo. Auditor/Dirección no pueden listar ni administrar personal llamando directamente a la API.
- El alta utiliza Auth Admin exclusivamente dentro de Edge; ninguna clave privilegiada se entrega al frontend. La cuenta se prepara bloqueada hasta completar credencial y membresía. Si falla la preparación inicial se intenta retirar la identidad que todavía no recibió permisos.
- Las contraseñas temporales tienen 192 bits aleatorios y vencen en 24 horas. El servidor conserva solamente una huella de la temporal, en un esquema privado con RLS y sin acceso directo de clientes. Tras el cambio no conserva una huella de la contraseña permanente.
- RLS, RPC y Storage bloquean a cuentas con cambio obligatorio pendiente, incluso si un cliente antiguo intenta saltar la pantalla de contraseña. Cambiar `user_metadata` no concede autorización.
- La renovación temporal invalida sesiones anteriores; completar el cambio usa una versión de credencial comprobada para detectar una renovación concurrente. Auth invalida la sesión usada para cambiar la contraseña: el cliente inicia una sesión nueva antes de abrir el espacio de trabajo.
- Desactivar revoca el acceso de datos antes de confirmar el bloqueo en Auth. Los borradores/colas locales permanecen conservados; offline una revocación remota se conoce al reconectar, dentro de las reglas ya existentes.
- Las operaciones de membresía se serializan y vuelven a verificar al administrador dentro de la transacción. Se mantiene la prohibición de modificar permisos propios.
- Respuestas administrativas no cacheables; listas y actividad no contienen contraseñas ni huellas. Los secretos temporales solo se entregan en la respuesta de creación/renovación al administrador autorizado.

Se aplicaron únicamente las nuevas migraciones `capo_user_management`, `capo_password_completion_sessions` y `capo_completed_credential_privacy`. Las fases anteriores 01–04 y su revisión mantienen huellas y fecha, verificadas de nuevo. No se reejecutaron ni modificaron Aren o sus conexiones.

## Textos e indicadores

En la candidata se sustituyen «Modo local sin autenticación», «Administración local» y la afirmación de que los datos se guardan solo en el dispositivo. El encabezado distingue conexión pendiente de verificar, sincronización en curso, sincronización confirmada, cambios/conflictos pendientes, falta de red y fallo de verificación con CAPO. La mera señal de red del navegador no se presenta como conexión confirmada al servidor. La lista de usuarios indica que debe actualizarse para consultar cambios recientes.

La versión DEMO conserva su comportamiento local; las correcciones de texto se aplican a la candidata autenticada.

## Verificación y respaldos

- **77/77** pruebas unitarias, de seguridad y PostgreSQL local.
- **34/34** regresiones de navegador de las funciones anteriores.
- **12/12** escenarios de navegador 2.0, incluidos Gestión de usuarios, restricciones de rol, cambio obligatorio y errores reales de respuesta simulados. Comprobación adicional de ancho móvil sin desbordamiento de la página.
- **7/7** comprobaciones contra Supabase real: altas de los tres roles, bloqueo antes del cambio, nueva sesión, roles, desactivación con JWT abierto, renovación e inventario sin secretos.
- **3/3** comprobaciones desde la interfaz HTTPS pública: alta real, primer acceso móvil con cambio de contraseña y desactivación desde la pantalla que bloquea el dispositivo ya abierto.
- Chrome confirma los requisitos de instalación desde HTTPS y el acceso offline; comprobación manual de versión/manifest/iconos sin perder datos. Los archivos públicos se contrastan por SHA-256.
- Las cuentas adicionales de regresión quedaron desactivadas, sin borrar cuentas ni modificar las credenciales/permisos de las cuentas base Administrador, Auditor y Dirección utilizadas por el usuario.

Respaldo previo de fuentes: `E:\Respaldos\CAPO-pre-conflicto-firma-20261213T171535Z.zip`. Configuración Auth, membresías, permisos, registros y definiciones de funciones anteriores se respaldaron con DPAPI fuera de Git en la carpeta privada de CAPO. Las credenciales de pruebas adicionales permanecen cifradas; no se publicaron.

Advisors conserva el aviso de protección de contraseñas filtradas del plan de pago; no se contrata ni habilita una función paga. Los avisos informativos de tablas privadas sin políticas corresponden a una denegación deliberada de acceso directo. SMTP continúa pendiente por decisión del usuario; el alta manual funciona sin él y no afirma haber verificado la dirección mediante un correo enviado.

## Actualizar

En la candidata instalada: **Copias de seguridad → Buscar actualizaciones → Actualizar ahora**. El pie debe mostrar `2.0.0-rc.3`. Se conserva la misma identidad de PWA, bases locales y colas. No reinstalar ni borrar datos. Si quedan cambios de la instancia anterior que no pudo guardar, exportar antes su respaldo JSON, como se indicó para RC2.

Pendiente repetir instalación/actualización y uso táctil en el Android físico del usuario. La emulación móvil y las pruebas HTTPS no sustituyen esa aceptación física.
