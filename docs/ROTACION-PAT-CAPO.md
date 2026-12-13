# Sustitución del PAT en desarrollo

Desde PowerShell local e interactivo:

```powershell
& "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" -X utf8 "E:\Proyectos\capo-auditorias-demo\scripts\configure-capo-pat.py" --rotate --clipboard
```

Ejecutar primero el comando. Cuando aparezca la indicación, copiar únicamente el PAT CAPO-desarrollo-v2 desde su fuente segura, volver a PowerShell y presionar Enter sin pegarlo. El asistente lee y vacía el portapapeles actual; el historial y la sincronización del portapapeles de Windows quedan fuera de esa garantía.

La candidata se valida en memoria contra la identidad CAPO, el registro existente de fases, RLS, Storage, Realtime y permisos directos. Auth se respalda cifrado; se comprueba lectura y escritura reenviando el valor actual de disable_signup, sin cambiar su comportamiento. La configuración MCP no se modifica. No se repiten migraciones ni se consultan otros proyectos.

Solo después de esas verificaciones se sustituye el archivo DPAPI activo, respaldando el cifrado anterior. Si falla la comprobación previa, el PAT activo permanece igual. La comprobación de lectura local posterior restaura el anterior si falla. El PAT anterior no se revoca automáticamente.

El resultado sanitizado queda en `%LOCALAPPDATA%\CAPO-Codex\last-rotation-verification.json`. No compartir archivos DPAPI, credenciales, portapapeles ni resultados HTTP privados. Tras la confirmación se pueden continuar las tareas autorizadas de Auth y publicación candidata; la rotación por sí sola no publica ni configura esos flujos.
