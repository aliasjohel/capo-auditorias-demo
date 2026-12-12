# Autorización de CAPO por Alejandro, incluso a distancia

**Enfoque vigente solicitado por el usuario: evaluar y adoptar PAT propio restringido a CAPO, en lugar de continuar OAuth.** Ver [PAT-CAPO-VIABILIDAD.md](PAT-CAPO-VIABILIDAD.md). El asistente de Client ID/Client Secret descrito abajo corresponde al enfoque anterior; no introducir un PAT allí. La aplicación OAuth existente queda sin cambios. La configuración real tampoco se modificó durante la evaluación.

Verificado el 12/12/2026. Procedimiento preparado; autorización pendiente. No se creó una aplicación OAuth estática ni se realizaron cambios en Supabase.

## Valores confirmados para la aplicación propia (actualización)

Actualización del usuario: Alejandro ya creó y guardó la aplicación con esta configuración. El Client ID y Client Secret aún no se introdujeron localmente. Seguir [CONFIGURAR-CAPO-MCP-LOCAL.md](CONFIGURAR-CAPO-MCP-LOCAL.md) y el asistente privado preparado; no enviar secretos por chat/WhatsApp. Paso SQL 01 completado y verificado, fecha UTC `2026-12-12 19:32:15.981555+00`; paso 02 aún no ejecutado. No repetir migraciones anteriores. Los párrafos anteriores a esta actualización que dicen «no se creó» describen el estado histórico.

El usuario confirma que Alejandro ve las dos opciones de aprobación y la selección de proyectos. Se verificó Codex CLI **0.177.1**: la ayuda local admite cliente preinscrito, secreto de cliente y login `--no-browser`. [OpenAI documenta registro estático y callback por servidor](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#oauth-client-registration-and-callbacks). Compatibilidad del mecanismo confirmada; el canje real sigue pendiente hasta crear/configurar la aplicación y completar un intento.

Usar estos campos:

| Campo | Valor |
| --- | --- |
| Nombre | CAPO Auditorías — Codex MCP |
| Website URL | https://aliasjohel.github.io/capo-auditorias-demo/ |
| Callback / Redirect URL | http://127.0.0.1:55432/callback |
| Who approves access? | Each member, for themselves / Cada miembro, por su cuenta |
| Which projects can it reach? | Let them choose / Déjalos elegir |
| Scopes iniciales, únicamente | projects:read y database:read |

El sitio es una referencia de la aplicación existente; no es el callback ni se modifica la publicación. Se recomienda aprobación por miembro para que cada grant conserve su identidad y permisos vigentes: Alejandro también puede autorizar como Owner. Tu rol Developer no cambia; con estos scopes podrías autorizar tu propia lectura posteriormente. [Supabase permite combinar aprobación por miembro y selección de proyectos](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/scoped-access); los ajustes se deben elegir deliberadamente porque no se pueden desactivar después de guardarlos. No elegir acceso a todos los proyectos durante el consentimiento.

Los [metadatos públicos del proveedor](https://api.supabase.com/.well-known/oauth-authorization-server) anuncian issuer `https://api.supabase.com`, `authorization_response_iss_parameter_supported=true`, PKCE S256 y autenticación de cliente confidencial. Por eso se puede fijar el callback anterior para un cliente estático nuevo con callback explícito. Se comprobó que el puerto 55432 estaba libre en esta computadora; comprobar de nuevo al iniciar. No abrirlo en el router/firewall público. El callback se configura SOLO para CAPO, nunca mediante opciones globales:

```toml
# Fragmento de la configuración PRIVADA de Codex, fuera del repositorio.
# Integrar en la entrada existente de CAPO; no duplicar tablas TOML.
[mcp_servers.supabase-capo]
url = "https://mcp.supabase.com/mcp?project_ref=pvbrrjaceohzievqhqjp&read_only=true"
scopes = ["projects:read", "database:read"]

[mcp_servers.supabase-capo.oauth]
client_id = "REEMPLAZAR_POR_EL_CLIENT_ID_REAL"
callback_url = "http://127.0.0.1:55432/callback"
callback_port = 55432
# El secreto real se incorpora únicamente de forma privada en el equipo.
# No ponerlo en esta guía, Git, chat, WhatsApp ni frontend.
```

Este fragmento es una plantilla, no se aplicó a la configuración activa ni inició OAuth. El secreto del cliente confidencial debe introducirse localmente por el propietario/operador mediante un medio privado; no pedirlo por chat. No usar `codex mcp add` sin preparar el retorno: puede iniciar login automáticamente. Registrar el callback exacto anterior y configurar AMBOS campos callback_url/callback_port, además del client_id/secret reales, antes de iniciar el intento. Si la CLI genera otro redirect_uri, detenerse y contrastar configuración/metadatos; no autorizar con una URL aproximada ni recurrir a DCR.

Para el primer intento preparado:

```powershell
codex mcp login supabase-capo --no-browser --scopes projects:read,database:read
```

Enviar al celular de Alejandro exclusivamente el enlace de autorización generado por ese intento. Él inicia sesión, verifica la aplicación/organización, elige **Specific projects** y SOLO **CAPO / pvbrrjaceohzievqhqjp**, revisa lectura y confirma. `Let them choose` por sí solo no concede un grant acotado: la selección posterior es imprescindible. [Supabase documenta esos dos scopes para verificar MCP sin escrituras](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/mcp-scoped-access).

El teléfono puede terminar con error de conexión a 127.0.0.1:55432 porque apunta al teléfono. Alejandro copia la URL completa de retorno y la entrega por el canal privado acordado para pegarla en la terminal ORIGINAL que espera. Contiene un código de uso único: no publicarla ni enviarla al chat del asistente. Sin posibilidad de ese retorno privado, usar la sesión remota de la opción B. No se necesita instalar un servidor en el teléfono ni hacer público el callback. El éxito requiere confirmación de la terminal y posterior verificación de acceso concedido y consultas de lectura.

No existe todavía una app creada/client_id conocido en esta sesión: no se puede entregar un enlace de consentimiento vigente antes de ese registro y del intento local. No usar el endpoint MCP como enlace de autorización. No habilitar scopes de escritura, secretos, proyectos/organización, Auth o Storage por anticipado.

## Estado manual confirmado por el usuario

Paso 00 completado: proyecto CAPO verificado en panel, rol SQL postgres, tres permisos necesarios verdaderos, sin objetos/funciones/bucket/políticas/archivos CAPO previos, publicación supabase_realtime existente sin tablas CAPO. Paso 01 ejecutado: cinco tablas con RLS=true, cuatro conteos a cero y registro de instalación confirmado. Únicamente falta contrastar la fecha `applied_at`; no repetir 00/01 ni cambiar los scripts ya ejecutados. OAuth se tramita en paralelo a las siguientes fases manuales.

## Qué está confirmado

El destino es CAPO auditorios, ref `pvbrrjaceohzievqhqjp`, de la organización indicada por el usuario: Alejandro Díaz Auditorias. La pantalla anterior mostró esa organización, pero el acceso autenticado al proyecto todavía no pudo comprobarse.

La conexión local independiente se llama `supabase-capo` y ahora está en solo lectura:

```text
https://mcp.supabase.com/mcp?project_ref=pvbrrjaceohzievqhqjp&read_only=true
```

Se comprobó que el resto de la configuración local no cambió. No se modificaron el rol Developer ni las conexiones de Aren.

## Condición para que el permiso OAuth también sea exclusivo de CAPO

`project_ref` limita la sesión MCP, pero no reduce el alcance del token OAuth. Supabase distingue clientes estáticos con acceso acotado de clientes registrados dinámicamente; estos últimos no utilizan grants por proyecto. El flujo actual no tiene un cliente estático configurado y la pantalla ofreció todos los proyectos presentes y futuros. Repetir ese consentimiento como propietario no lo convertiría en un permiso exclusivo de CAPO. [Guía MCP y acceso OAuth acotado](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/mcp-scoped-access).

Se necesita una aplicación OAuth estática independiente, por ejemplo «CAPO MCP», con selección de proyectos habilitada. En sus ajustes, **Which projects can it reach?** debe estar en **Let them choose**. En el consentimiento posterior, Alejandro elegirá **Specific projects** y únicamente CAPO. Esa función depende de la disponibilidad de la opción en la aplicación; si no aparece, hace falta consultar a Supabase antes de continuar. No se recomienda aprobar acceso global por urgencia. [Acceso acotado](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/scoped-access), [disponibilidad anunciada](https://supabase.com/changelog/scoped-access-oauth-apps-public-alpha).

No hay que cambiar el rol del desarrollador. Si en el futuro se habilitan permisos por miembro, se evaluarán por separado; no es necesario hacerlo para este consentimiento del propietario.

## Preparación con Alejandro

1. Alejandro abre [OAuth Apps de su organización](https://supabase.com/dashboard/org/htwovomlnqzstbedmrsr/apps) con su cuenta de propietario. Verifica el nombre de la organización antes de actuar. También puede abrir [el proyecto CAPO](https://supabase.com/dashboard/project/pvbrrjaceohzievqhqjp) y comprobar nombre, ref, región y plan gratuito. Estos enlaces de preparación **no conceden acceso**.
2. Primero comprueba si están disponibles los ajustes anteriores en una aplicación OAuth propia. No debe modificar la aplicación de terceros «Codex» ni los permisos de aplicaciones de Aren.
3. Si se decide registrar «CAPO MCP», será una **aplicación OAuth**, no un nuevo proyecto Supabase ni una rama de base. Su creación y configuración son cambios administrativos que Alejandro debe realizar/autorizar expresamente; aquí solo están documentados. [Registro de una aplicación](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration#create-an-oauth-app).
4. Para la primera verificación, registrar únicamente permisos de lectura necesarios: `projects:read` y `database:read`. Mantener el parámetro MCP `read_only=true`. No solicitar permisos para crear proyectos, facturación, ramas ni cambios de configuración ajenos a la verificación. Ampliaciones para desarrollar se revisarán después de verificar el acceso.
5. El técnico configura el `client_id` estático y su secreto exclusivamente para `supabase-capo`, sin DCR como alternativa silenciosa. Codex instalado admite `--oauth-client-id` y `--oauth-client-secret`. El secreto se introduce en una terminal privada, no en el chat, WhatsApp, frontend, repositorio o documentación. Codex guarda ese secreto en su configuración local; proteger el archivo y mantenerlo fuera de Git. [Registro estático en Codex](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#oauth-client-registration-and-callbacks).
6. Registrar exactamente el callback que muestre Codex. No reutilizar el puerto del intento anterior. Si hace falta fijarlo, usar ajustes de callback **solo de `supabase-capo`**, no ajustes globales que puedan afectar Aren. Un puerto escrito en la URL no configura por sí solo el puerto del listener.

No existe aún un `client_id` estático ni un secreto de esta aplicación. Por eso todavía no puede generarse un enlace de consentimiento exclusivo y verificable para enviarlo a Alejandro. No usar los enlaces del intento dinámico cancelado ni armar una URL manual sin estado y PKCE.

## Opción A: Alejandro autoriza desde su celular o computadora

La ayuda de la CLI instalada y la documentación de Codex confirman un modo con retorno manual. La compatibilidad del flujo general está documentada; aún falta probarlo de extremo a extremo con la aplicación estática de CAPO. [Modo sin navegador local](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#other-cli-commands).

Después de completar los requisitos anteriores:

1. En una terminal privada de la computadora donde se usará la conexión, iniciar:

   ```powershell
   codex mcp login supabase-capo --no-browser
   ```

2. Mantener esa terminal abierta. Enviar por WhatsApp **solo el enlace de autorización generado para ese intento**. Ese enlace no es el endpoint MCP, ni el portal del proyecto. No tiene un valor permanente reutilizable: contiene estado y PKCE vinculados al proceso local.
3. Alejandro abre el enlace en su dispositivo e inicia sesión por sí mismo. Debe ver la aplicación esperada, su organización y una selección que incluya **solo CAPO**. Si vuelve a aparecer únicamente «todos los proyectos actuales y futuros», detenerse sin aprobar.
4. Alejandro revisa los permisos de lectura y da su consentimiento como propietario. No comunica contraseñas, MFA ni claves administrativas.
5. Al terminar, el navegador puede intentar abrir `127.0.0.1` y mostrar que no puede conectarse. En su teléfono, esa dirección apunta al teléfono, no a la computadora del desarrollador. Eso no confirma ni descarta por sí solo el consentimiento.
6. El modo manual necesita introducir en la terminal original la **URL completa de retorno** que quedó en el navegador, para que Codex valide estado/emisor y canjee el código con su PKCE. Esta URL contiene un código sensible de uso único: no publicarla, pegarla en este chat ni mandarla a grupos. Si no disponen de una forma privada de hacer ese retorno directamente a la terminal, usar la opción B. No pedir a Alejandro access_token, refresh_token ni su archivo de credenciales.
7. Considerar terminada la autorización solo cuando la terminal confirme éxito. Después, cerrar el intento y retirar los enlaces/códigos temporales del intercambio privado. Si expira, iniciar uno nuevo; no editar los parámetros de una URL anterior.

## Opción B: sesión remota autorizada sobre la computadora del desarrollador

Alejandro puede operar personalmente una ventana privada o perfil temporal de navegador en la computadora donde está esperando Codex, mediante un medio de acceso remoto confiable que ambos autoricen. Él realiza el inicio de sesión, MFA y consentimiento. No se guardan sus contraseñas y se cierra su sesión web al finalizar. El callback local llega automáticamente al equipo correcto y no hay que trasladar el código entre dispositivos.

Esta opción resuelve el retorno, **no** el alcance: también exige la aplicación estática y la selección exclusiva de CAPO. No instalar herramientas de acceso remoto ni abrir puertos nuevos automáticamente. No conectarse al panel usando credenciales de Aren.

## Verificación posterior, todavía sin escrituras de proyecto

- Revisar **Authorized apps → Manage app → View access** dentro de la organización de Alejandro: la nueva autorización debe mostrar únicamente CAPO, sin proyectos futuros. No revocar ni modificar otras autorizaciones. [Revisión del acceso concedido](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/manage-oauth-app-access).
- Si el cliente expone metadatos del grant de forma segura, comprobar `project_refs` igual a `["pvbrrjaceohzievqhqjp"]`. `null` significa acceso global; no es aceptable aquí. No imprimir el token para comprobar este campo. [Metadatos del grant](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/update-for-scoped-access#read-granted-projects-from-the-token-response).
- Refrescar el MCP y verificar su URL/identidad, acceso a tablas y migraciones mediante herramientas de lectura y consultas `SELECT`. Mantener el modo solo lectura. No usar una escritura seguida de rollback como prueba.
- Los tools de organización/cuenta no están disponibles en modo MCP limitado a proyecto; un grant por proyecto también restringe consultas de organización. Corroborar la organización y el plan en el panel del propietario y contrastar los identificadores disponibles, sin ampliar el acceso para obtener esos datos.
- No probar acceso contra las bases de Aren. El alcance se comprueba en el grant y la configuración. No crear proyectos o ramas para hacer una prueba negativa.
- Confirmar que la conexión funciona con Avast nuevamente activo, sin cambiar el antivirus desde la automatización.

Solo después de esta verificación se preparará la habilitación de los permisos de desarrollo necesarios, siempre limitada a CAPO, antes de aplicar migraciones o desplegar funciones.

## Objetivo del lunes 14 de diciembre

- Sábado 12: resolver autorización exclusiva, verificar identidad y permisos; después habilitar el entorno de aceptación con cuentas sintéticas y roles.
- Domingo 13: integrar y probar acceso/recuperación, dos cuentas y dos dispositivos, controles en curso visibles, colas offline, reintentos, conflictos, fotos/videos/firmas, RLS/Storage, baja de cuentas y restauración.
- Lunes 14: aceptación de la candidata con datos sintéticos y revisión de resultados; mantener la DEMO disponible. No anunciar sincronización lista ni sustituir la versión publicada si falta validación remota.

El avance local ya tiene 57 pruebas de lógica y 36 de navegador aprobadas (34 de regresión y 2 con proveedor simulado); esas pruebas no sustituyen la verificación real. El acceso OAuth acotado sigue siendo una dependencia externa del calendario. Si no puede resolverse, se informará el bloqueo y no se ampliarán permisos para llegar a la fecha.

## Mensaje de preparación para enviar a Alejandro

> Alejandro: necesitamos autorizar una conexión independiente para CAPO, manteniendo mi rol Developer. Por favor revisá tu organización en https://supabase.com/dashboard/org/htwovomlnqzstbedmrsr/apps y el proyecto https://supabase.com/dashboard/project/pvbrrjaceohzievqhqjp . Primero debemos confirmar que una aplicación OAuth estática permita elegir proyectos específicos. No apruebes el permiso de todos los proyectos actuales y futuros. Después te enviaremos el enlace OAuth de un intento vigente limitado a CAPO; podrás abrirlo desde tu teléfono o computadora. No hace falta compartir tu contraseña, MFA ni claves secretas.
