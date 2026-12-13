# PAT CAPO-desarrollo: entrada privada y aceptación de solo lectura

Estado inicial: el usuario generó el PAT desde su cuenta, limitado exclusivamente a `pvbrrjaceohzievqhqjp`, con caducidad declarada de 90 días y permisos de desarrollo. El valor no se entregó al asistente. Se preparó únicamente `supabase-capo`, deshabilitado hasta completar la verificación. No se ejecutaron migraciones ni escrituras remotas; paso 01 completado, paso 02 pendiente. Las demás conexiones se conservaron mediante comparación del TOML antes/después.

## Corrección de permisos Windows — 12/12/2026

Se reprodujo el fallo informado antes de pedir el PAT. `Set-Acl` fallaba al reaplicar el descriptor a la carpeta CAPO ya protegida: `PrivilegeNotHeldException`, identificando **SeSecurityPrivilege**. El usuario actual era propietario y tenía FullControl; no faltaban permisos ordinarios de escritura. La versión anterior probaba carpetas nuevas y no cubría suficientemente la segunda ejecución sobre la carpeta protegida. DPAPI no había llegado a utilizarse en el fallo.

Se reemplazó esa operación por lectura/escritura explícita de **AccessControlSections.Access (DACL)** mediante las API de .NET Framework en Windows PowerShell 5.1. No se cambia propietario ni grupo y no se solicita acceso a la SACL de auditoría. Si la DACL ya es la esperada, se comprueba y no se vuelve a escribir. Se conserva acceso únicamente para el SID del usuario y SYSTEM; no depende de nombres de grupos traducidos. La copia de permisos del archivo temporal de configuración también usa solo DACL. Referencia: [Microsoft distingue los permisos de DACL y SACL](https://learn.microsoft.com/en-us/windows/win32/api/aclapi/nf-aclapi-setnamedsecurityinfow).

El asistente comprueba ahora DPAPI con datos aleatorios antes de solicitar el PAT. Los diagnósticos ACL contienen solo código HRESULT, versión de PowerShell y cultura; no comandos, entorno ni credenciales. Se fija el ejecutable de Windows PowerShell del sistema, sus módulos y codificación UTF-8. No requiere Ejecutar como administrador ni habilitar privilegios de auditoría.

Verificación: **18/18 pruebas** ejecutadas desde Windows PowerShell **5.1.19041.7940**, cultura/UI **es-ES**, sin elevación; **18/18** desde PowerShell 7. Se añadieron carpetas ya protegidas, ejecuciones repetidas, rutas con espacios/acentos/ñ, culturas es-AR/es-ES, originales cifrados preservados, error de permisos antes del prompt y fallo DPAPI antes de introducir el secreto. La carpeta real de CAPO pasó el self-test y dos preparaciones consecutivas. El runtime privado instalado ya está actualizado. No se usó un PAT real ni se contactó Supabase.

Comprobación opcional local, sin PAT, red ni cambios de configuración MCP:

```powershell
& 'E:\Proyectos\capo-auditorias-demo\scripts\configurar-capo-pat.cmd' --self-test
```

Esperado: `acl_and_owner_verified=true`, `dpapi_roundtrip_verified=true`, `credentials_read_or_written=false`, `remote_requests=false`. El comando de entrada del PAT de la sección siguiente permanece igual; utilizar el token que ya fue creado.

## Único comando para introducirlo

Abrí vos mismo una ventana local de PowerShell en esta computadora y ejecutá:

```powershell
& 'E:\Proyectos\capo-auditorias-demo\scripts\configurar-capo-pat.cmd' --configure
```

El asistente solicita **PAT CAPO-desarrollo** sin eco. Pegalo ahí, no en el comando ni en este chat. No es Client ID, Client Secret, service_role ni clave API. Se rechaza el formato Legacy; el prefijo restringido no prueba por sí solo el alcance, que fue confirmado por vos en el panel. No se pide acceso global ni se prueban proyectos ajenos.

El PAT se cifra mediante DPAPI de Windows para tu cuenta y se guarda en `%LOCALAPPDATA%\CAPO-Codex\capo-desarrollo.dpapi`, fuera del repositorio. La carpeta se protege para tu usuario/SYSTEM. No hay copia del PAT en texto plano ni variable global. Se debe volver a introducir si se cambia de computadora o cuenta de Windows; no copiar el cifrado como supuesto token portable. El respaldo previo de config.toml también está cifrado en `%USERPROFILE%\.codex\capo-private-backups\`.

Después de pegarlo, limpiar el portapapeles y su historial si correspondiera. No compartir la pantalla del panel de credenciales ni adjuntar archivos privados al chat. Para recuperar de una interrupción, ejecutar primero el comando sin argumentos para conocer el estado, sin exponer el PAT.

## Qué comprueba automáticamente

1. Identidad mediante GET del proyecto en Management API, únicamente para CAPO. Exige ref `pvbrrjaceohzievqhqjp`, nombre CAPO auditorias/auditorios y slug de organización `htwovomlnqzstbedmrsr`, identificado en la preparación anterior del panel de Alejandro. Si el proyecto fue transferido, detenerse y confirmar el nuevo destino antes de actualizar esta guarda.
2. Inicialización MCP con la misma credencial, la URL fija siguiente y selección de herramientas de lectura:

   `https://mcp.supabase.com/mcp?project_ref=pvbrrjaceohzievqhqjp&read_only=true&features=database,docs`

3. Ausencia de herramientas de escritura en el listado MCP. Una consulta SELECT comprueba el contexto `supabase_read_only_user` o una transacción de solo lectura. No se intenta escribir para probar permisos.
4. Registro de instalación 01 mediante un SELECT fijo de metadatos a la API, con `read_only=true`: proyecto, huella del paso, fecha UTC **2026-12-12 19:32:15.981555+00**, cinco tablas con RLS y los cuatro conteos a cero. Se espera solo el paso 01; este verificador es el punto de aceptación inicial, no una instrucción para retroceder cambios posteriores.

No ejecuta CREATE/ALTER/INSERT/UPDATE/DELETE, no aplica ni repite migraciones y no crea proyectos/servicios. No acepta SQL ni URLs arbitrarios. Los redirects HTTP se rechazan para no reenviar credenciales a otros destinos. No desactiva HTTPS, antivirus o comprobaciones de certificados. Las respuestas de error no se imprimen porque pueden contener información sensible.

Si todas las comprobaciones pasan, habilita **solo la conexión de lectura** `supabase-capo`. Los permisos de escritura del PAT NO habilitan escritura en esta conexión: la URL y la lista local siguen restringidas. No se habilita automáticamente un modo de desarrollo con escritura.

Resultados esperados: `identity_verified=true`, `mcp_read_only_verified=true`, `step_01_verified=true`, `remote_writes=false`, `migrations_applied=false`, `connection_write_enabled=false`. Al final: `connection_enabled=true`, `configured_read_only=true`, `encrypted_pat_present=true`, `helper_configured=true`, `oauth_config_present=false`.

El resumen de aceptación sin credenciales queda en `%LOCALAPPDATA%\CAPO-Codex\last-readonly-verification.json`. Se puede compartir el resumen JSON o mensaje de error, nunca el archivo cifrado, config.toml, tokens ni encabezados.

## Si se detiene

- **HTTP 403 al verificar identidad:** revisar que el PAT incluya **Project settings / Read only**, siempre únicamente en CAPO. No conceder organización, cuenta ni claves secretas para resolverlo.
- **401:** token incorrecto, vencido/revocado o error de autenticación; conservar la conexión deshabilitada y revisar en tu panel, sin enviar el valor.
- **Consulta de metadatos rechazada:** no se conceden permisos al rol de lectura ni se elimina RLS. Revisar el error y el mecanismo de lectura soportado antes de continuar. No se declara exitosa la verificación parcial.
- **Registro/fecha/conteos diferentes:** no borrar ni repetir 01. Revisar si hubo avances manuales posteriores y actualizar la aceptación de forma explícita.
- **Error TLS/red:** no se aplica una alternativa insegura ni se cambia de proyecto. Informar el mensaje resumido.

Para consultar estado local sin red:

```powershell
& 'E:\Proyectos\capo-auditorias-demo\scripts\configurar-capo-pat.cmd'
```

Para repetir únicamente la aceptación de lectura con el PAT ya cifrado:

```powershell
& 'E:\Proyectos\capo-auditorias-demo\scripts\configurar-capo-pat.cmd' --verify
```

## Consumo por Codex

La configuración usa un helper local de headers, soportado por [Codex HTTP MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#streamable-http-servers). El helper está instalado fuera del repositorio; descifra en memoria, vuelve a comprobar identidad y entrega Authorization directamente al transporte MCP. **No ejecutar manualmente el comando interno `--headers` ni capturar su salida:** por protocolo entrega el secreto al proceso consumidor. Rechaza salida visible en una terminal. No existe un secreto en el TOML.

No se conservan ajustes OAuth dentro de CAPO y la CLI confirmó que no había credenciales OAuth almacenadas para esa entrada. No se tocó la app OAuth de Alejandro ni ninguna conexión de Aren. Tras la aceptación, refrescar únicamente `supabase-capo` en Codex si la sesión no carga la configuración nueva. Si el entorno no admite helpers locales, informarlo; no sustituirlo silenciosamente por un token en texto plano.

Referencias API: [identidad del proyecto](https://supabase.com/docs/reference/api/v1-get-project), [consulta SQL y parámetro read_only](https://supabase.com/docs/reference/api/v1-run-a-query). No se ha probado aún el token real porque falta tu entrada privada.

Verificación local vigente: **13 pruebas PAT + 5 de configuración anterior**, todas aprobadas en ambos hosts indicados arriba. Incluyen cifrado/descifrado real DPAPI y ACL en archivos ficticios, reaplicación sobre carpeta protegida, rechazo de destino/organización/contexto incorrectos, preservación de otras conexiones, aceptación completa simulada, fallo que mantiene la conexión deshabilitada, ausencia de credenciales en reportes y errores, y rechazo de entrada no interactiva. No equivalen a una conexión real a CAPO.
