@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo   H3 STUDIO  -  http://127.0.0.1:8899/#prompt
powershell -NoProfile -Command "$ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254*' -and $_.InterfaceAlias -notmatch 'vEthernet' } | Select-Object -First 1).IPAddress; if ($ip) { Write-Host ('  LAN: http://' + $ip + ':8899/#prompt') }"
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [x] Node.js not found. Install it first: https://nodejs.org
  pause
  exit /b 1
)

rem --- 1) already running? open it ---
powershell -NoProfile -Command "try { $r = Invoke-WebRequest 'http://127.0.0.1:8899/api/ping' -UseBasicParsing -TimeoutSec 2; if ($r.Content -match 'H3-Studio') { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
  echo   Already running, opening browser...
  start "" "http://127.0.0.1:8899/#prompt"
  exit /b 0
)

rem --- 2) remove a stale server recorded by the last run ---
powershell -NoProfile -Command "$d = '%~dp0'; $p = Join-Path $d 'server.pid'; if (Test-Path $p) { try { $id = [int]((Get-Content $p -Raw).Trim()); $pr = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($pr -and $pr.ProcessName -eq 'node') { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } } catch {}; Remove-Item $p -Force -ErrorAction SilentlyContinue }"

echo   Starting H3 Studio (guard + server)...
start "" wscript.exe "%~dp0start-hidden.vbs"

echo   Waiting for http://127.0.0.1:8899 ...
powershell -NoProfile -Command "$ok = $false; for ($i = 0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest 'http://127.0.0.1:8899/api/ping' -UseBasicParsing -TimeoutSec 1; if ($r.Content -match 'H3-Studio') { $ok = $true; break } } catch {}; Start-Sleep -Milliseconds 500 }; if ($ok) { exit 0 } else { exit 1 }"

if errorlevel 1 (
  echo   [x] Failed to start. See guard.log in this folder.
  pause
  exit /b 1
)

echo   OK - opening http://127.0.0.1:8899/#prompt
start "" "http://127.0.0.1:8899/#prompt"
timeout /t 2 >nul
