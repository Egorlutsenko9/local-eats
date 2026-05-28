@echo off
setlocal
set "ROOT=%~dp0"
set "FRONT=%ROOT%local-eats-frontend"

if not exist "%FRONT%" (
  echo [ERROR] Folder local-eats-frontend not found.
  pause
  exit /b 1
)

cd /d "%FRONT%"

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
  )
)

if not exist "node_modules" (
  echo Installing frontend dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo Starting frontend at http://localhost:5173 ...
call npm.cmd run dev
endlocal
