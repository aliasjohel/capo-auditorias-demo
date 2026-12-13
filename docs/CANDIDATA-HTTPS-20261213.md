# CAPO Auditorías 2.0 · Candidata HTTPS

Publicada el 13/12/2026 para aceptación. No es la versión definitiva.

URL: https://aliasjohel.github.io/capo-auditorias-candidata/

Publicación de archivos compilados exclusivamente en `aliasjohel/capo-auditorias-candidata`, commit `e57d80fe52544fe313dbea95424dd9f45be84c04`. GitHub Pages confirma `built` y HTTPS obligatorio. Los 28 archivos públicos verificables coinciden por SHA-256 con `dist-v2`. Sin fuentes SQL, PAT, credenciales de prueba, planillas originales ni respaldos en el repositorio de publicación. La DEMO mantiene su instalación separada. La candidata usa ID `/capo-auditorias-candidata/` y su propio ámbito de service worker.

## Instalar y acceder

1. Abrir la URL en Chrome Android actualizado, con internet. Esperar la carga completa.
2. Menú ⋮ → Instalar aplicación / Agregar a pantalla principal → Instalar, según la versión de Chrome.
3. Abrir **CAPO 2.0** desde el icono e iniciar sesión con una cuenta sintética autorizada.
4. Esperar a que el panel indique Sincronizado antes de la primera prueba offline. No borrar datos del navegador ni reinstalar para actualizar.

Las tres cuentas de Administrador, Auditor A y Dirección ya existen y fueron verificadas contra Auth real. Sus contraseñas permanecen cifradas con DPAPI para el usuario de Windows, fuera del repositorio. Para consultar y copiar las credenciales privadamente en esta PC:

```powershell
& "E:\Proyectos\capo-auditorias-demo\scripts\abrir-accesos-prueba.cmd"
```

El visor abre una ventana local con contraseñas ocultas y botones de copia. No imprime secretos. El modo de comprobación DPAPI y la apertura/cierre de la interfaz fueron verificados. Copiar/mostrar las credenciales solo en un entorno privado. Utilizar Administrador en PC, Auditor en Android y Dirección en otro navegador o dispositivo; esta última cuenta solo ve su sucursal y no edita.

Solo usar registros ACEPTACIÓN y contenido ficticio. No incorporar datos empresariales ni importar respaldos reales.

## Autenticación y seguridad aplicadas

- Identidad CAPO `pvbrrjaceohzievqhqjp` y fases 01, 02, 03, 04 y revisión existentes comprobadas sin repetir migraciones.
- Registro público y acceso anónimo deshabilitados: solicitudes reales devuelven `signup_disabled` y `anonymous_provider_disabled`.
- Retorno Auth fijado exactamente a la candidata HTTPS, sin comodines ni localhost; contraseña mínima de 12 caracteres, confirmación de correo activa, rotación de refresh tokens y cambio seguro de correo activos.
- `capo-admin` versión 2 mantiene JWT obligatorio y valida usuario, membresía activa, rol, proyecto, origen y URL de retorno. Su destino público fue actualizado a la candidata. Pruebas reales de desactivación/reactivación y bloqueo del JWT abierto aprobadas.
- Cinco tablas con RLS; escrituras directas de clientes denegadas, permisos por sucursal y RPC controladas. Bucket privado con evidencias originales y límite de 20 MB por archivo.
- El frontend admite enlaces con token hash y enlaces implícitos del mailer predeterminado, limpia los tokens de la URL y solicita nueva contraseña. Errores de enlaces vencidos vuelven al acceso. Pruebas simuladas; no equivalen a entrega de correo real.
- PAT nuevo activo; anterior respaldado cifrado y no revocado. Ninguna conexión de Aren fue modificada.

Respaldos previos de fuentes: `E:\Respaldos\CAPO-pre-candidata-20261213T160229Z.zip` y `E:\Respaldos\CAPO-pre-candidata-20261213T160320Z.zip`. Configuración Auth y estado remoto previo respaldados con DPAPI en la carpeta privada de CAPO. No se borraron datos ni evidencias existentes.

## Validaciones

| Grupo | Resultado |
| --- | --- |
| Unitarias y SQL local | 69/69 |
| Regresión navegador | 34/34 |
| Acceso, invitación, recuperación y enlaces vencidos simulados | 7/7 |
| Sesiones, permisos, concurrencia, evidencias, revocación y Edge reales | 38/38 |
| Navegadores locales con Supabase real, offline y reconexión | 10/10 |
| Recuperación de originales en IndexedDB nativo | 2/2 |
| Navegadores desde HTTPS, incluido Auditor con pantalla móvil emulada | 10/10 |
| Instalabilidad Chrome y acceso offline, local / HTTPS | 6/6 y 6/6 |
| Integridad de archivos HTTPS | 28/28 |
| Registro público y anónimo reales | Rechazados |
| npm audit con lockfile actual | 0 vulnerabilidades conocidas |
| Credenciales en artefacto público | 0 coincidencias |

El primer ensayo de Realtime usaba una espera demasiado corta; con espera explícita a la entrega real pasó sin cambios de servidor. La prueba offline espera que termine la sincronización previa antes de desconectar; así verifica el estado inicial y la cola offline por separado.

Advisors de seguridad: dos avisos informativos por tablas internas sin políticas, con RLS y sin acceso directo a clientes (denegación deliberada). Persiste el aviso de protección contra contraseñas filtradas; no se habilitó una función de pago. No se contrataron servicios.

## Pendientes

**Correo, por decisión del usuario:** no hay proveedor SMTP ni remitente autorizado. Supabase rechazó las plantillas personalizadas con `entitlement_required` en el proveedor predeterminado del plan gratuito. Las plantillas propuestas están en `auth-templates-pendientes.json`, sin aplicar. Invitaciones y recuperación están implementadas y probadas en simulación; el envío y la recepción reales quedan pendientes de SMTP. El servicio integrado limita destinatarios a miembros de la organización, por lo que no sirve para las cuentas sintéticas `@example.test`. No anunciar correo terminado.

**Android físico:** instalación y apertura desde icono, pantalla/teclado, cámara y galería, video hasta los límites admitidos, firma táctil, reproducción/descarga/compartir informes, funcionamiento en modo avión, reconexión con otro dispositivo, actualización y opción Más tarde sin pérdida de borradores. Usar los casos A01–A15 de `PRESENTACION-LUNES-20261214.md`; A16 depende de SMTP. La emulación y los criterios de instalabilidad no sustituyen la instalación física.

La autorización offline conserva acceso previamente comprobado durante hasta ocho horas; una revocación remota se conoce al reconectar. La sincronización no reemplaza los respaldos externos.
