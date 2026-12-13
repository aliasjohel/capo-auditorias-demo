# Decisión de conexión: PAT restringido a CAPO

**Aceptación real completada:** se reutilizó el PAT cifrado, se verificaron identidad, organización, MCP de lectura y paso 01 desde Windows PowerShell 5.1. `supabase-capo` está habilitada solo para lectura. [Resultados, corrección del parser y diagnósticos](PAT-CAPO-USO-LOCAL.md). No se aplicaron migraciones ni se habilitó escritura; los estados pendientes de abajo corresponden a la evaluación previa.

**Actualización:** el usuario ya generó CAPO-desarrollo (proyecto exclusivo y caducidad declarada de 90 días). El [asistente PAT cifrado y la verificación de lectura](PAT-CAPO-USO-LOCAL.md) están implementados. La configuración local de CAPO está preparada/deshabilitada hasta su entrada privada; el token real no fue recibido ni verificado todavía. Las instrucciones de preparación de abajo describen la evaluación anterior.

Evaluación del 12/12/2026. No se creó ni recibió un token; no se modificó la configuración activa ni se ejecutaron operaciones remotas. Paso SQL 01 confirmado; paso 02 pendiente. No repetir 01 ni ejecutar el esquema completo mediante db push sin reconciliar el avance manual.

Viable según la [documentación oficial de PAT](https://supabase.com/docs/guides/platform/personal-access-tokens): una cuenta con acceso al proyecto puede crear un PAT limitado a ese proyecto y a recursos concretos. El token no amplía el rol Developer. Descartar tokens Legacy/full access. La elección del project_ref en MCP complementa la restricción real del token; no la sustituye.

Primer token recomendado: **CAPO-verificacion**, desde la cuenta del desarrollador en https://supabase.com/dashboard/account/tokens . Seleccionar únicamente CAPO, `pvbrrjaceohzievqhqjp`, dentro de Alejandro Díaz Auditorias. Recursos iniciales:

| Recurso | Acceso |
| --- | --- |
| Project settings | Read only |
| Database | Read only |
| Migrations | Read only |

El tercer recurso permite consultar historial nativo para contrastarlo con el registro manual. Después de verificar identidad/alcance, el mantenimiento necesitará Database y Migrations Read and write, y Edge Functions Read and write cuando se despliegue. Advisors/Logs Read only se añaden solo para los controles correspondientes. No habilitar recursos de cuenta, organizaciones, proyectos globales, facturación, ramas o lectura de secretos por conveniencia. Ver el mapa de herramientas en la misma documentación.

## Compatibilidad y límites

- **MCP:** Supabase admite PAT por Authorization Bearer. Codex admite `bearer_token_env_var` y helpers locales de headers. Se comprobaron esas opciones en la ayuda/documentación; aún no se ensayó con un PAT real. [MCP Supabase, autenticación manual](https://supabase.com/docs/guides/ai-tools/mcp#manual-authentication), [Codex HTTP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#streamable-http-servers).
- **CLI 3.6.0 instalada:** su ayuda admite token por entorno y objetivos explícitos. Usar SUPABASE_ACCESS_TOKEN SOLO en el proceso hijo CAPO. No reemplazar una variable global ni credenciales guardadas que puedan usar otras conexiones. La ayuda de `login` rechaza tokens de proyecto/organización: no utilizar login para este PAT. Evitar link, que solicita lectura de claves adicionales innecesarias para empezar. Hay que probar cada comando con sus permisos efectivos; no conceder alcance global si falla.
- **Management API:** Bearer al endpoint fijo del proyecto. No usar credenciales de base como alternativa para eludir restricciones del PAT.
- **Rol:** Developer permite datos/DDL y despliegue de funciones; Auth/SMTP/URLs/plantillas, configuración administrativa y alta de secretos de funciones siguen requiriendo Owner/Admin. [Matriz oficial](https://supabase.com/docs/guides/platform/access-control). El mantenimiento habitual puede automatizarse; autonomía administrativa completa requiere una delegación formal distinta. No se propone cambiar roles ahora.

## Procedimiento previsto, todavía no aplicado

1. Crear el token restringido desde la cuenta propia y comprobar en el panel alcance a CAPO solamente. El prefijo del token no prueba por sí solo su alcance. No solicitar ni entregar el valor por chat, WhatsApp, capturas o argumentos de comandos.
2. Preparar una entrada local sin eco y almacenamiento con Windows Credential Manager o DPAPI. Adaptar el asistente existente para PAT: el asistente OAuth actual solicita OTRO tipo de secreto y no debe utilizarse para ingresar este token.
3. Codex recibe el Bearer mediante helper local que descifra únicamente en memoria; CLI lo recibe en el entorno de su proceso hijo, Management API en headers de memoria. No guardarlo en frontend, Git, .env de la app ni variables globales. El PAT es herramienta interna de desarrollo, no una credencial para usuarios finales.
4. Fijar SOLO la conexión `supabase-capo` en `https://mcp.supabase.com/mcp?project_ref=pvbrrjaceohzievqhqjp&read_only=true&features=database,docs`. Desactivar la selección OAuth dentro de esa entrada al migrarla; no tocar las conexiones existentes de Aren.
5. Antes de cualquier escritura: GET `https://api.supabase.com/v1/projects/pvbrrjaceohzievqhqjp`; cotejar ref/ID, nombre y organización. Verificar la organización en el panel inicial y conservar su identificador esperado. Ante diferencia, 401/403 o acceso ambiguo, detenerse. No enviar peticiones de prueba a Aren.
6. Consultar el registro `capo_private.install_steps`: confirmar 01, fecha UTC `2026-12-12 19:32:15.981555+00`, cinco tablas RLS y conteos vacíos. Contrastar historial nativo sin reejecutar la migración. Primera verificación solo con SELECT/read-only.
7. Tras validar, preparar permisos/operaciones de mantenimiento puntuales y guardas de destino para todos los comandos. La autorización del token no equivale a aprobar cualquier operación destructiva. Mantener credenciales personales renovables/revocables y repetir la validación tras transferir el proyecto o cambiar permisos.

Para comprobar CLI sin cambios, el comando descubierto es `supabase db query --remote=pvbrrjaceohzievqhqjp --read-only "select current_user"`, con el token ya inyectado privadamente. Su ayuda anuncia database_read y posibles permisos adicionales de rama según la ruta. No se ejecutó: falta el PAT. Si exige permisos extra, revisar la ruta o usar Management API/MCP, sin ampliar automáticamente el token.
