# Verificación del paquete manual — 12/12/2026

> Acta histórica de preparación local. Posteriormente se verificó el PAT, se habilitó desarrollo y se aplicaron 02–04 con pruebas reales. Ver el [informe vigente](../docs/RESULTADOS-V2-ACEPTACION-20261212.md). No repetir las fases ya instaladas.

Rama `develop/v2-multiusuario`. Sin conexión autenticada ni escrituras a Supabase remoto; sin modificaciones a Aren ni a la DEMO publicada.

| Comprobación ejecutada | Resultado |
| --- | --- |
| `npm test` | 66/66 aprobadas |
| `npm run test:e2e` | 34/34 aprobadas |
| `npm run test:v2:e2e` | 2/2 aprobadas con proveedor interceptado/sintético |
| `npm run build:v2` | Correcta; advertencia de tamaño de bundles existente |
| `node scripts/prepare-manual.mjs --check` | Generación y hashes consistentes |
| `git diff --check` | Sin errores de whitespace |

Pruebas SQL con PostgreSQL real embebido (PGlite 0.6.3), esquemas Auth/Storage simulados, roles anon/authenticated y datos sintéticos locales. Se ejecutaron las fases completas del paquete, verificaciones y controles de RLS; no se simularon como simples comparaciones de texto.

Comprobado: rechazo de URL incorrecta y objetos CAPO desconocidos, preservación de objetos anteriores, rollback de fase fallida, bucket ausente/incorrecto, cierre de RPC durante fases intermedias incluso con privilegios predeterminados permisivos, search_path fijo y ausencia de definer público, orden de fases, repetición idempotente, bootstrap de cuenta existente confirmada, contraste de visibilidad con/sin membresía, bloqueo/reapertura sin pérdida y rechazo de bucket público al reabrir.

La suite de seguridad prueba sucursales/roles, conflictos CAS, recibos idempotentes, cambio de contenido con opid repetido, rechazo de reintentos de otro perfil, archivos privados, revocación y bloqueo de cuentas anónimas/no confirmadas/bloqueadas/eliminadas aun con sesión SQL existente. La regresión de navegador cubre PDF sin URL, firma/fotos/videos, copias, IndexedDB/offline, actualización de service worker e identidad/iconos. Android es emulado en estas pruebas; no equivale a una instalación física.

Pendiente: identidad/privilegios reales del proyecto en panel, ejecución manual de migraciones, Auth/correo, despliegue Edge, Data API, asesores de seguridad, Storage/Realtime reales, recuperación completa y dos dispositivos físicos. Ver PRUEBAS-REALES.md. El consumo real no fue consultado. Persisten siete avisos preexistentes de dependencias en la cadena de ExcelJS (cinco moderados y dos altos), pendientes de evaluación antes de producción. No se ejecutó una actualización forzada incompatible.

El paquete no contiene usuarios precargados, claves, respaldos, planillas ni archivos de evidencias. Las cuentas de prueba se crean manualmente después y no deben confundirse con una instalación definitiva limpia.
