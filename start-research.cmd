@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "archive=%USERPROFILE%\Downloads\d4-2025del.zip"
if not "%~1"=="" set "archive=%~f1"
set "dc=docker compose -p bridgeai-v2 -f compose.research.yaml"
%dc% config -q || exit /b 1
%dc% up -d --build --wait || exit /b 1
%dc% exec -T backend test -f /app/data/model/pipeline.joblib
if not errorlevel 1 goto verify
if not exist "%archive%" (
  echo Supply the 2025 national ZIP as the first argument. Your existing project is unchanged.
  exit /b 1
)
docker volume inspect bridge-ai_bridge-data >nul 2>&1
if not errorlevel 1 (
  echo Checking original scores read-only...
  %dc% run --rm --no-deps -v bridge-ai_bridge-data:/baseline:ro -e DATA_DIR=/baseline backend python -m scripts.audit_baseline || exit /b 1
)
%dc% cp "%archive%" backend:/tmp/2025Del.zip || exit /b 1
%dc% exec -T backend python -m scripts.ingest_nbi --archive /tmp/2025Del.zip --independent --research-size 20000 --seed 83 || exit /b 1
%dc% exec -T backend python -m ml.train --trials 4 || exit /b 1
:verify
%dc% exec -T backend python -m scripts.audit_baseline || exit /b 1
curl.exe -fsS http://localhost:3010/api/health || exit /b 1
echo Open http://localhost:3010/model
