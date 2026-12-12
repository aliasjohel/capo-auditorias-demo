@echo off
setlocal
set "CAPO_PYTHON=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if not exist "%CAPO_PYTHON%" (
  echo No se encontro el Python local de Codex. No se modifico la configuracion.
  exit /b 1
)
"%CAPO_PYTHON%" -X utf8 "%~dp0configure-capo-mcp.py" %*
exit /b %ERRORLEVEL%
