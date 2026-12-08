@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -Command "$d = '%~dp0'; foreach ($f in @('guard.pid','server.pid')) { $p = Join-Path $d $f; if (Test-Path $p) { try { $id = [int]((Get-Content $p -Raw).Trim()); Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } catch {}; Remove-Item $p -Force -ErrorAction SilentlyContinue } }; Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and ($_.CommandLine -match 'guard\.js' -or $_.CommandLine -match 'H3-Studio.*server\.js') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
echo H3 Studio stopped.
