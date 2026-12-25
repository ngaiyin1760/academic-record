@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel% neq 0 (
  echo Python was not found on PATH.
  exit /b 1
)
python "%~dp0sync.py"
endlocal
