# Деплой с Windows на VPS 45.11.92.217 (запускать в PowerShell, где SSH работает).
# Usage: .\scripts\deploy-from-local.ps1 [-User root] [-Host 45.11.92.217]

param(
  [string]$SshUser = "root",
  [string]$SshHost = "45.11.92.217"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Remote = "${SshUser}@${SshHost}"

Write-Host "==> Upload .env and run deploy on $Remote"
Write-Host "    (SSH must work from this machine)"

ssh $Remote "mkdir -p /var/www/digital.worldcashbox.ru"
scp "$ProjectRoot\.env" "${Remote}:/var/www/digital.worldcashbox.ru/.env"
scp "$ProjectRoot\scripts\deploy-vps.sh" "${Remote}:/tmp/deploy-vps.sh"
ssh $Remote "chmod +x /tmp/deploy-vps.sh && bash /tmp/deploy-vps.sh"

Write-Host "==> Smoke test"
ssh $Remote "curl -s http://127.0.0.1:3100/health; echo"
