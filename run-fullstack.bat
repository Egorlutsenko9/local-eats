@echo off
setlocal
set "ROOT=%~dp0"
set "BACK=%ROOT%local-eats-backend"
set "FRONT=%ROOT%local-eats-frontend"

if not exist "%BACK%" (
  echo [ERROR] Folder local-eats-backend not found.
  pause
  exit /b 1
)

if not exist "%FRONT%" (
  echo [ERROR] Folder local-eats-frontend not found.
  pause
  exit /b 1
)

cd /d "%BACK%"

if not exist ".env" (
  (
    echo DATABASE_URL=postgresql://postgres:postgres@localhost:5433/localeats?schema=public
    echo PORT=5000
    echo JWT_ACCESS_SECRET=access_secret
    echo JWT_REFRESH_SECRET=refresh_secret
    echo JWT_ACCESS_EXPIRES_IN=15m
    echo JWT_REFRESH_EXPIRES_IN=30d
    echo REDIS_HOST=localhost
    echo REDIS_PORT=6379
  ) > .env
)

echo Starting Docker services (Postgres + Redis)...
call docker compose up -d
if errorlevel 1 (
  echo [WARN] Docker compose failed. Ensure Docker Desktop is running.
)

if not exist "node_modules" (
  echo Installing backend dependencies...
  call npm.cmd install
)

echo Generating Prisma client...
call npx.cmd prisma generate

echo Applying Prisma migrations...
call npx.cmd prisma migrate deploy

if not exist "%FRONT%\node_modules" (
  echo Installing frontend dependencies...
  cd /d "%FRONT%"
  call npm.cmd install
  cd /d "%BACK%"
)

set "SKIP_BACKEND=0"
powershell -NoProfile -Command "$x = Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue; if ($x) { exit 0 } else { exit 1 }" >nul 2>&1
if "%errorlevel%"=="0" (
  echo Port 5000 is already in use. Skipping backend start.
  set "SKIP_BACKEND=1"
)

echo Opening backend and frontend terminals...
if "%SKIP_BACKEND%"=="0" (
  start "LocalEats Backend" cmd /k "cd /d ""%BACK%"" && npm.cmd run start:dev"
)
start "LocalEats Frontend" cmd /k "cd /d ""%FRONT%"" && npm.cmd run dev"

echo Done. Frontend: http://localhost:5173  Backend: http://localhost:5000
endlocal

