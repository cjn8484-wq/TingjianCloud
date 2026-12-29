@echo off
cd /d "%~dp0"
"C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1216-84-0_26.1216.84.0_x64__3k8sg7r9htsxt\dependencies\native\powershell\pwsh.exe" -NoProfile -STA -File ".tools\baidu-connect.ps1"
if errorlevel 1 pause
