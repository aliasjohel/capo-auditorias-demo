# Introducir credenciales OAuth de CAPO localmente

La aplicación **CAPO Auditorías — Codex MCP** fue creada por Alejandro, según confirmó el usuario: aprobación por miembro, selección de proyectos y únicamente projects:read/database:read. La conexión local todavía necesita Client ID y Client Secret. No se comprobó autorización OAuth ni se inició un consentimiento nuevo. Paso SQL 01 completado y verificado; paso 02 **no ejecutado**. No repetir migraciones.

## Obtener los campos

Alejandro entra a su organización **Alejandro Díaz Auditorias → ajustes → OAuth Apps → CAPO Auditorías — Codex MCP**. En la ficha/configuración de la app busca **Client ID** y **Client Secret**. No son el project_ref ni las claves API de CAPO. El Client ID es el identificador público de la aplicación; el secreto autentica al cliente confidencial durante el canje. [Integración OAuth de Supabase](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration).

Si el secreto se mostró solo al crear la app y no se conservó, Alejandro debe revisar la opción de regeneración de ESA aplicación. No rotar secretos de Supabase Auth/JWT, claves API, contraseñas ni aplicaciones de Aren. Si la interfaz no ofrece cómo recuperarlo/regenerarlo, detenerse y consultar la ayuda de Supabase, sin crear claves alternativas.

El secreto debe pasar directamente del panel a la entrada privada local. Si tu cuenta puede consultar la ficha, hacerlo desde esta computadora. Si no, Alejandro puede operar personalmente una sesión remota autorizada en esta computadora, usando un navegador privado para abrir su panel e introducir el secreto en la terminal local. No contratar/instalar acceso remoto automáticamente. Cerrar su sesión del panel al terminar. No enviar el secreto por chat, WhatsApp, capturas, email ni archivos de proyecto. También se puede usar un gestor de contraseñas ya aprobado con intercambio cifrado, si ustedes ya disponen de él; no crear ni contratar un servicio para este paso.

## Asistente preparado

Abrir **vos mismo una ventana local de PowerShell** en Windows. No introducir credenciales en una consola operada o registrada por el asistente. Ejecutar solamente este comando, sin añadir credenciales como argumentos:

```powershell
& 'E:\Proyectos\capo-auditorias-demo\scripts\configurar-capo-mcp.cmd' --configure
```

El asistente solicita Client ID y luego Client Secret **sin eco**. Escribir/pegar cada valor en su pregunta correspondiente; no escribir comandos que contengan el secreto. Al terminar, limpiar el portapapeles y su historial si se utilizó para copiarlo. No usar pantalla compartida/grabación que pueda revelar la ficha de credenciales.

El asistente:

- Solo acepta la conexión `supabase-capo` preexistente con la URL exacta de CAPO en solo lectura; rechaza otra URL y configuraciones adicionales desconocidas.
- Prepara scopes `projects:read`/`database:read`, callback `http://127.0.0.1:55432/callback` y listener 55432 exclusivamente en CAPO. No cambia ajustes OAuth globales.
- Modifica únicamente esa entrada en `%USERPROFILE%\.codex\config.toml`. Analiza el TOML antes/después y compara todas las demás configuraciones, incluidas conexiones ajenas. Si detecta cambios concurrentes, se detiene.
- Genera un respaldo cifrado con DPAPI de Windows en `%USERPROFILE%\.codex\capo-private-backups\`; comprueba que descifra correctamente con TU cuenta Windows. No escribe un respaldo en texto plano.
- Conserva los permisos del archivo al reemplazarlo. No inicia login, no solicita permisos a Supabase ni ejecuta SQL.
- Muestra únicamente indicadores de presencia y coincidencia; no muestra credenciales ni contenido del archivo.

Codex guarda el Client Secret en su configuración local en texto claro; el cifrado DPAPI corresponde al respaldo, no a ese archivo activo. Mantener config.toml privado, fuera de Git, respaldos públicos y carpetas compartidas. Esto es el mecanismo de cliente confidencial [documentado por OpenAI](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#oauth-client-registration-and-callbacks).

## Comprobar sin iniciar OAuth

```powershell
& 'E:\Proyectos\capo-auditorias-demo\scripts\configurar-capo-mcp.cmd'
```

Esperado tras introducir los valores: `prepared=true`, `url_matches=true`, `scopes_match=true`, `callback_matches=true`, `client_id_present=true`, `client_secret_present=true`. `oauth_authorization=not_checked` es correcto: configuración y autorización son pasos diferentes. Compartir únicamente estos indicadores, nunca config.toml o archivos de credenciales.

Si aparece «Operación detenida», no introducir el secreto por chat para diagnosticar. Ejecutar el modo de comprobación y comunicar solo indicadores y el punto del proceso donde se detuvo. El archivo original se conserva si falla la validación previa. Si Windows impidió el reemplazo o hubo una interrupción, revisar el archivo y el respaldo privado antes de reintentar; no eliminar otras conexiones.

## Después: consentimiento de lectura

Una vez confirmado `prepared=true`, iniciar en la misma computadora y mantener la terminal abierta:

```powershell
codex mcp login supabase-capo --no-browser --scopes projects:read,database:read
```

Con aprobación por miembro, tu cuenta Developer puede autorizar estas lecturas sin promoción; Alejandro también puede usar su cuenta. Elegir en el consentimiento **Specific projects** y únicamente **CAPO / pvbrrjaceohzievqhqjp**. Si se ofrece solamente acceso global, cancelar. No confundir el enlace de autorización generado con la URL MCP.

Para hacerlo desde el celular de Alejandro, seguir el retorno manual ya descrito en AUTORIZACION-CAPO.md. La URL completa de retorno lleva un código sensible; se introduce directamente en la terminal local por el canal privado acordado, nunca aquí. No mandar Client Secret ni códigos al asistente. Primero confirmar éxito de Codex y el grant exclusivo; después verificar acceso de lectura y el registro del paso 01. No usar otra conexión ni activar escritura para comprobarlo.

## Verificación del asistente

Cinco pruebas locales con configuraciones ficticias aprobadas: preservación del resto del TOML y reejecución estable, rechazo de proyecto/credenciales/ajustes incompatibles, soporte de BOM/CRLF/tablas entrecomilladas, respaldo DPAPI descifrable, conservación de ACL y reemplazo sin restos temporales, y rechazo de entrada de secretos desde una sesión no interactiva. No se utilizaron secretos reales ni las bases de Aren. El modo de comprobación real confirmó URL CAPO correcta y credenciales todavía ausentes.
