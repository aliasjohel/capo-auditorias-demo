# Continuidad de CAPO al transferir el mismo proyecto

Preparación del 12/12/2026. No se transfirió nada. La organización destino todavía no fue identificada ni autorizada. El proyecto esperado sigue siendo `pvbrrjaceohzievqhqjp`.

## Identidad estable

Supabase documenta que una transferencia de organización mantiene el ref, URL y claves del proyecto, los datos, usuarios/sesiones Auth, archivos, funciones y Realtime. [Qué conserva la transferencia](https://supabase.com/docs/guides/platform/project-transfer/what-changes).

Por eso CAPO utiliza el proyecto, no el nombre de Alejandro ni el identificador de su organización, como identidad técnica. La identidad pública del cliente y del servidor se centralizó en `supabase/functions/_shared/capo-project.js`, sin secretos. Las bases locales siguen siendo `capo-v2-<project_ref>-<user_id>` y la clave de sesión sigue siendo `capo-v2-auth-<project_ref>`: sus nombres existentes no cambian. No se toca la identidad de la PWA instalada ni se abre, elimina o migra automáticamente la base DEMO.

No es necesario cambiar toda la aplicación por un cambio de propietario del mismo proyecto. Las validaciones siguen rechazando otra URL/ref. Crear otra base y copiar información sería una migración diferente; requeriría revisar configuración, cuentas y datos, y no está autorizado aquí.

## Dos niveles de permisos distintos

Las cuentas de negocio viven en Supabase Auth y `capo_members`; no se deducen del propietario de la organización. La empresa deberá revisar quién conserva el rol Administrador de CAPO y dar de alta su cuenta mediante el procedimiento seguro. Transferir la organización no debe promover usuarios automáticamente.

Los permisos de administración de Supabase sí dependen de la organización. Un grant OAuth ligado a la organización anterior pierde acceso al proyecto transferido. La nueva organización deberá revisar/autorizar `supabase-capo`, manteniendo la selección exclusiva de este mismo ref y el rol Developer del desarrollador cuando se conceda acceso. No reutilizar las conexiones de Aren ni quitarles sus restricciones. [Acceso de aplicaciones después de cambios de organización](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/manage-oauth-app-access).

## Preparación, sin ejecutar la transferencia

1. El propietario confirma la organización destino y su plan. Según los requisitos publicados, quien transfiere debe ser Owner de origen y tener la membresía requerida en destino con la misma cuenta. [Requisitos](https://supabase.com/docs/guides/platform/project-transfer/requirements).
2. Revisar los chequeos de Supabase: cuota gratuita, restricciones, integraciones y funciones disponibles. Si aparece un costo o bloqueo, detenerse. No contratar, pausar, eliminar o cambiar otros proyectos para resolverlo. El repositorio de GitHub Pages y una posible integración GitHub de Supabase son elementos distintos: no desconectar nada automáticamente.
3. La conexión exclusiva ya funciona con PAT cifrado y se verificaron identidad e inventario. [Estado vigente](V2-ESTADO.md). Después de una transferencia se debe verificar su alcance/acceso en destino y actualizar explícitamente la guarda administrativa de organización; no hace falta modificar la identidad técnica del cliente. No iniciar un OAuth amplio como alternativa automática.
4. Antes de la operación autorizada, cada dispositivo guarda los datos y descarga una copia local normal y una **copia de recuperación de su cuenta**. Si hay conflictos, conservar ambas versiones. La aplicación ahora exporta también operaciones, dependencias y originales pendientes; no incluye credenciales ni permisos como autoridad.
5. Cuando haya acceso, el administrador exporta la copia independiente del servidor con originales. Verificar recuperación usando datos sintéticos antes de confiar en ella. No almacenar una copia duplicada de todas las evidencias dentro del mismo bucket gratuito.
6. El propietario ejecuta la transferencia únicamente después de aprobar destino, permisos y condiciones. Aquí no se solicitaron ni ejecutaron endpoints de transferencia, ni se amplió OAuth para hacerlo.

## Comprobaciones después de una transferencia autorizada

- Verificar en el panel que CAPO pertenece a la nueva organización, conserva el mismo ref y sigue en el plan aprobado. No prometer ausencia de interrupciones: los cambios de plan pueden reiniciar servicios. [Comportamiento de la transferencia](https://supabase.com/docs/guides/platform/project-transfer).
- Reautorizar la administración de CAPO si es necesario. Que el MCP necesite otra autorización no significa que se hayan perdido datos ni que la PWA deba reinstalarse.
- Desde dos cuentas y dispositivos, comprobar inicio de sesión, roles/sucursales, lectura de controles en curso, envío de un cambio sintético, Realtime, offline y reintento. Confirmar que los UUID y revisiones no se duplican.
- Comparar fotos, videos y firmas con sus hashes; comprobar PDF/Excel y respaldos. Probar que Dirección y usuarios desactivados no pueden escribir y que RLS/Storage siguen privados.
- Revisar las cuentas administrativas de la aplicación con el dueño. No cambiar membresías ni permisos de otros proyectos y no borrar IndexedDB para intentar recuperar una conexión.

## Recuperación local de la cola

En el panel de sincronización: **Recuperar cambios pendientes → Descargar copia de recuperación**. El archivo queda ligado al mismo proyecto y cuenta, con verificación de integridad. Contiene información y archivos sensibles de esa cuenta: conservarlo protegido fuera del navegador.

Para restaurarlo, entrar con esa misma cuenta, seleccionar el archivo y confirmar. Antes se descarga una copia del estado actual. Si hay operaciones actuales incompatibles para el mismo registro, la restauración se detiene para revisión. Las operaciones se conservan con sus identificadores para que los reintentos sean idempotentes; el servidor vuelve a comprobar permisos y revisiones. Un archivo de recuperación no puede conceder privilegios ni renovar la verificación offline.

La recuperación de cuenta y sincronización ya se probaron contra CAPO real, con datos sintéticos y dos contextos Edge independientes. La transferencia y su aceptación posterior, incluidos dispositivos físicos, siguen pendientes de autorización y ejecución por el propietario.
