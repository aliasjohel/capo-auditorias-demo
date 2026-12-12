# Auth, cuentas y función administrativa

Solo proyecto **pvbrrjaceohzievqhqjp**. No solicitar ni pegar secretos en el chat. Estas operaciones son manuales: no se han ejecutado remotamente.

## Alejandro: configuración Auth

En Authentication, habilitar proveedor Email y confirmación de correo; deshabilitar altas públicas y acceso anónimo. No basta con ocultar Registro en la aplicación. Revisar [configuración general](https://supabase.com/docs/guides/auth/general-configuration). Exigir contraseñas de al menos 12 caracteres donde la configuración lo permita, sin contratar funciones pagas.

Para la primera prueba en esta computadora:

- Site URL: `http://127.0.0.1:4174/`.
- Redirect URLs: exactamente `http://127.0.0.1:4174/`.
- Enlaces de invitación y recuperación: usar las plantillas siguientes.

La candidata definitiva de aceptación necesita una URL HTTPS propia acordada; cuando exista, añadir EXACTAMENTE su ruta completa con barra final a las URLs de retorno y actualizar Site URL y CAPO_APP_URL. No usar comodines ni la raíz de la DEMO actual como retorno 2.0. `127.0.0.1` en un teléfono apunta al propio teléfono: no permite comprobar Android contra esta computadora. No publicar aún una versión definitiva para resolver esto. La prueba Android queda pendiente hasta disponer de una candidata HTTPS autorizada.

En Authentication → Email Templates, reemplazar los enlaces de las plantillas **Invite user** y **Reset password**, conservando su texto/estilo autorizado:

```html
<!-- Invite user -->
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=invite">Aceptar invitación a CAPO</a>
<!-- Reset password -->
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=recovery">Cambiar contraseña de CAPO</a>
```

Son plantillas distintas, no pegar ambos enlaces en un mismo mensaje. `.RedirectTo` debe coincidir con la ruta exacta configurada. [Supabase documenta estas variables](https://supabase.com/docs/guides/auth/auth-email-templates). No compartir enlaces de acceso ni sus tokens. La candidata consume el token, permite establecer contraseña y limpia la URL; probar expiración y reutilización.

El [SMTP predeterminado](https://supabase.com/docs/guides/auth/auth-smtp) limita los destinatarios a miembros autorizados del equipo y tiene restricciones de envío; no habilita correo empresarial general. No agregar auditores a la organización de Supabase para sortear esa limitación. Alejandro puede configurar un SMTP ya autorizado y compatible con el presupuesto cero; si no existe, usar cuentas sintéticas creadas desde Auth Users para las pruebas de contraseña, dejando invitación/recuperación como pendientes explícitos. No crear servicios ni contratar planes. Las contraseñas se introducen únicamente en el panel seguro o aplicación y se comunican por el canal privado acordado con el titular, nunca en SQL/archivos/chat.

## Despliegue manual de capo-admin

Después de 04/05, abrir Edge Functions DEL MISMO PROYECTO → crear/desplegar desde Editor, nombre **capo-admin**. Si ya existe una función de ese nombre desconocida, detenerse y respaldar/revisar su fuente antes de reemplazarla. Copiar `edge/capo-admin.ts` completo como entrada `index.ts`; no requiere copiar archivos compartidos. El archivo se genera del handler probado y fija Supabase JS 2.120.0. Mantener **Verify JWT activado** ([funciones con usuarios](https://supabase.com/docs/guides/functions/auth)); no desactivarlo para evitar un 401.

Alejandro configura en los secretos/entorno de funciones:

```text
CAPO_ALLOWED_ORIGIN=http://127.0.0.1:4174
CAPO_APP_URL=http://127.0.0.1:4174/
```

El origen no tiene barra ni ruta; APP_URL lleva la ruta completa y barra final. En HTTPS con subcarpeta, el origen será `https://dominio` y APP_URL `https://dominio/ruta-capo/`. Deben corresponder al mismo origen. El handler rechaza destinos arbitrarios, credenciales, query/hash y HTTP fuera de loopback.

El entorno Supabase debe proporcionar `SUPABASE_URL` (exacta de CAPO), `SUPABASE_ANON_KEY` o `SUPABASE_PUBLISHABLE_KEY`, y `SUPABASE_SERVICE_ROLE_KEY` de servidor. No sobrescribir esos secretos incorporados ni copiarlos al frontend. Si faltan, Alejandro revisa el entorno de funciones en el panel; no exponerlos para diagnosticar. La clave administrativa se usa solo dentro de Edge para invitación/bloqueo Auth; las concesiones de datos pasan por la RPC con sesión del administrador y autorización en base.

Verificar desde CAPO: administrador invita; auditor/direction/cuenta desactivada no pueden administrar; nadie puede cambiar sus propios permisos. Si la invitación creó Auth pero falló el alta de permisos, no reenviar repetidamente: revisar el UUID de Auth y completar su ficha desde la administración con ese usuario existente. Una cuenta sin membresía activa no obtiene datos. Tras cambios de permiso comprobar dos sesiones reales.

## Cliente local

Developer obtiene la **publishable key** (`sb_publishable_...`) desde el panel verificado y la guarda SOLO localmente en `.env.local` de la raíz:

```text
VITE_CAPO_PUBLISHABLE_KEY=valor_publicable_del_proyecto_CAPO
```

No usar `service_role`, `sb_secret_`, contraseña de base ni JWT. El validador rechaza otra URL/ref o un formato no publicable. `.env.local` está ignorado por Git. Nunca adjuntar ese archivo al paquete. La clave publicable termina en el cliente por diseño; la protección son Auth, privilegios y RLS, no esconderla.

Con las dependencias instaladas: `npm run dev:v2`, abrir `http://127.0.0.1:4174/`. Reiniciar Vite después de cambiar `.env.local`. Esta ejecución de desarrollo requiere Node en esta computadora; los usuarios finales de la PWA HTTPS instalada no lo necesitarán. El build 2.0 usa `npm run build:v2` y queda en `dist-v2`; `npm run build` sigue generando DEMO. No subir dist-v2 ni sustituir Pages hasta la aceptación.

Iniciar Alejandro; el administrador crea catálogo autorizado, asigna sucursales y perfiles desde CAPO. **Auditor** requiere acceso a sucursal y `can_audit=true` para editar sus auditorías; **Direction** no escribe; `can_report` autoriza informes de esa sucursal. Verificar pantalla de cuenta y una operación real por rol. No otorgar roles de Supabase a los usuarios finales: sus perfiles pertenecen a CAPO.
