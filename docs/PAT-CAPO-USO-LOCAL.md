# PAT CAPO-desarrollo: entrada privada y aceptación de solo lectura

> Estado posterior: el usuario autorizó desarrollo y se completaron 02–04 y pruebas reales. `supabase-capo` está habilitado en desarrollo. Los apartados siguientes registran la incorporación inicial en lectura; no deben usarse para volver al punto 01. Ver [estado actual](V2-ESTADO.md) e [informe](RESULTADOS-V2-ACEPTACION-20261212.md). Usar `scripts/verify-capo-development.py` para las verificaciones actuales; no es necesario introducir otra vez el PAT.

## Estado vigente: conexión real verificada

El **12/12/2026 a las 22:17, hora de Buenos Aires**, se reutilizó el PAT ya cifrado y se completó la verificación real desde Windows PowerShell 5.1. No se volvió a pedir el secreto ni se leyó el portapapeles. Quedó **supabase-capo habilitado exclusivamente en lectura**.

| Comprobación real | Resultado |
| --- | --- |
| DPAPI | PAT existente descifrado correctamente en memoria |
| Management API / HTTPS | Peticiones completadas; identidad verificada |
| Proyecto | CAPO auditorias, pvbrrjaceohzievqhqjp, sa-east-1 |
| Organización | htwovomlnqzstbedmrsr, coincidente con la de Alejandro registrada |
| MCP | Autenticado; initialize, tools/list y SELECT correctos |
| Contexto SQL MCP | supabase_read_only_user; transaction_read_only=on |
| Herramientas de escritura | No expuestas por la conexión |
| Paso 01 | Ref, huella y fecha 2026-12-12 19:32:15.981555+00 coincidentes |
| Datos/RLS | Cinco tablas con RLS; members/records/operations/activity a cero |
| Escrituras o migraciones remotas | Ninguna |

La causa exacta del último error estaba en `sql_rows`: MCP devolvía un contenido textual que era JSON con un campo `result` de tipo string, y ese string contenía las filas JSON delimitadas como datos no confiables. El lector anterior admitía filas directas y prosa, pero no ese contenedor: su regex tomaba JSON escapado y terminaba en **JSONDecodeError**, que el manejador genérico ocultaba. El portapapeles y el almacenamiento DPAPI ya habían funcionado. No se observó un bloqueo de API, TLS o autenticación en estas comprobaciones; no se cambió el antivirus ni se omitieron certificados.

Se corrigió el lector con desempaquetado limitado de estructuras conocidas y decodificación JSON de datos, sin ejecutar la prosa/instrucciones que rodean los resultados. El runtime privado instalado también se actualizó y se repitió la aceptación completa con éxito. El resumen real está fuera de Git en `%LOCALAPPDATA%\CAPO-Codex\last-readonly-verification.json`; no contiene el PAT. Los apartados de captura siguientes sirven para reinstalación/rotación, **no hace falta volver a introducirlo ahora**.

### Diagnósticos específicos

Se incorporó identificación de etapas: `WINDOWS_PRIVATE_ACL`, `DPAPI_SELF_TEST`, `PAT_INPUT`, `DPAPI_STORE`, `DPAPI_LOAD`, `PROJECT_IDENTITY`, `MCP_INITIALIZE`, `MCP_SESSION`, `MCP_TOOL_LIST`, `MCP_SQL_SELECT`, `MCP_SQL_RESPONSE_PARSE`, `MCP_READ_ONLY`, `STEP01_API_SELECT`, `STEP01_RESPONSE_PARSE`, `STEP01_VALIDATION` y habilitación local de lectura. Un error anidado conserva la etapa más específica.

Los problemas de transporte distinguen `TLS_CERTIFICATE`, `TLS_HANDSHAKE`, `NETWORK_TIMEOUT`, `NETWORK_CONNECTION`, `HTTP_TRANSPORT` y `HTTP_RESPONSE_JSON`, además de códigos HTTP. No se imprime la excepción cruda ni el cuerpo del servidor. `%LOCALAPPDATA%\CAPO-Codex\last-diagnostic.json`, cuando hay un fallo, contiene etapa, tipo de excepción, fecha y código numérico opcional; nunca token, encabezados, cuerpo, argumentos o variables. Un fallo antiguo puede permanecer como diagnóstico histórico: el resumen de verificación exitosa más reciente tiene su propia fecha.

Pruebas vigentes: **27/27 desde Windows PowerShell 5.1**, incluidos contenedor MCP real reproducido con datos sintéticos, JSON anidado, errores de formato SQL/etapa, diagnóstico TLS sin contenido sensible y aislamiento de todas las pruebas respecto de la credencial real. Además se completaron las comprobaciones reales indicadas arriba. Se mantienen el proyecto fijo, las guardas de organización, la lectura y la integridad del paso 01. Paso 02 sigue pendiente; no se habilitó escritura.

---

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
& 'E:\Proyectos\capo-auditorias-demo\scripts\configurar-capo-pat.cmd' --configure --clipboard
```

Esperá la indicación del asistente. **Después** copiá el PAT existente desde su fuente segura, volvé a PowerShell y presioná solamente **Enter**, sin pegarlo. El programa lee directamente la memoria del portapapeles y vacía el portapapeles actual; no lo muestra, no utiliza `Get-Clipboard` por tuberías y no lo escribe en archivos de texto. No copiar de nuevo el comando después de copiar el PAT, porque reemplazaría el contenido. No es Client ID, Client Secret, service_role ni clave API. Se rechaza el formato Legacy; el prefijo restringido no prueba por sí solo el alcance, que fue confirmado por vos en el panel. No se pide acceso global ni se prueban proyectos ajenos.

### Corrección de entrada oculta y formato — 12/12/2026

Se comprobó el código real de `getpass.win_getpass` del Python instalado y se reprodujo con eventos ficticios el caso donde Ctrl+V devuelve `U+0016`, sin pegar texto. Esto explica un posible rechazo, pero no permite afirmar qué recibió la consola del usuario: no se inspeccionó su entrada real. Ahora ese control genera un mensaje específico, sin revelar valores. Si la consola no garantiza entrada oculta, se rechaza el fallback que podría mostrar texto.

Supabase sigue documentando **sbp_fc** como prefijo de los PAT restringidos. La documentación no define una longitud ni alfabeto exacto para el sufijo; se eliminó la conjetura anterior de longitud mínima y alfabeto demasiado estrecho. Se acepta el prefijo obligatorio y sintaxis Bearer ASCII opaca, incluyendo `~`, `+`, `/` y padding final, según [RFC 6750](https://www.rfc-editor.org/rfc/rfc6750#section-2.1). No se admiten credenciales Legacy, etiquetas Bearer pegadas, comillas, caracteres de control, token múltiple o claves API. Se eliminan solo espacios, tabulaciones y saltos accidentales, más BOM exterior; no se inventa un token a partir de valores parciales. [Formato documentado por Supabase](https://supabase.com/docs/guides/platform/personal-access-tokens).

El modo recomendado `--configure --clipboard` usa CF_UNICODETEXT y APIs Win32 con punteros de 64 bits declarados. Copia en memoria con límite de tamaño, desbloquea, vacía y cierra el portapapeles antes de guardar/cifrar. Si falla la lectura o limpieza, no continúa. No accede a otros proyectos y mantiene las mismas guardas de ref/organización/MCP de lectura. El modo `--configure` sin esa opción conserva la entrada oculta para escritura manual y detecta el control Ctrl+V.

**Límite de limpieza:** vaciar el portapapeles actual no garantiza borrar el historial Win+V, elementos fijados ni copias sincronizadas. Si esas funciones estaban activas, eliminar manualmente la entrada del PAT de ese historial; no se borran automáticamente entradas ajenas. No hay forma de garantizar la eliminación en gestores externos de portapapeles. El token permanece necesario en memoria para autenticar y se persiste únicamente cifrado con DPAPI.

Pruebas vigentes: **24/24 desde Windows PowerShell 5.1** con datos sintéticos. Incluyen reproducción real del lector `getpass` con Ctrl+V ficticio, Unicode/limpieza del portapapeles con APIs simuladas y memoria acotada, bloqueos/errores de limpieza, espacios accidentales y sufijo Bearer, rechazo de fallback visible y argumentos que podrían exponer credenciales. También se probó el flujo `--clipboard` con DPAPI y archivos reales de prueba, preservando las demás conexiones y sin PAT en reportes/TOML. No se leyó ni reemplazó el portapapeles interactivo del usuario; la aceptación con su token real sigue pendiente.

El PAT se cifra mediante DPAPI de Windows para tu cuenta y se guarda en `%LOCALAPPDATA%\CAPO-Codex\capo-desarrollo.dpapi`, fuera del repositorio. La carpeta se protege para tu usuario/SYSTEM. No hay copia del PAT en texto plano ni variable global. Se debe volver a introducir si se cambia de computadora o cuenta de Windows; no copiar el cifrado como supuesto token portable. El respaldo previo de config.toml también está cifrado en `%USERPROFILE%\.codex\capo-private-backups\`.

El modo portapapeles limpia su contenido actual automáticamente; revisar su historial si correspondiera. No compartir la pantalla del panel de credenciales ni adjuntar archivos privados al chat. Para recuperar de una interrupción, ejecutar primero el comando sin argumentos para conocer el estado, sin exponer el PAT.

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

Verificación local vigente: **19 pruebas PAT + 5 de configuración anterior**, todas aprobadas desde Windows PowerShell 5.1; las 18 pruebas previas también se comprobaron desde PowerShell 7. Incluyen cifrado/descifrado real DPAPI y ACL en archivos ficticios, reaplicación sobre carpeta protegida, captura/portapapeles, rechazo de destino/organización/contexto incorrectos, preservación de otras conexiones, aceptación completa simulada, fallo que mantiene la conexión deshabilitada, ausencia de credenciales en reportes y errores, y rechazo de entrada no interactiva. No equivalen a una conexión real a CAPO.
