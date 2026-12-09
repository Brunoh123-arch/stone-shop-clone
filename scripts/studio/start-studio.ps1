param(
  [int]$Port = 3333,
  [int]$DaemonPort = 3334,
  [switch]$Detach
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$BinDir = Join-Path $Root '.studio-bin'
$RuntimeDir = Join-Path $env:LOCALAPPDATA 'stone-studio'
$WatchdogScript = Join-Path $PSScriptRoot 'studio-watchdog.ps1'
$WatchdogPidFile = Join-Path $RuntimeDir 'watchdog.pid'

foreach ($d in @($BinDir, $RuntimeDir)) {
  if (-not (Test-Path $d)) {
    New-Item -ItemType Directory -Path $d -Force | Out-Null
  }
}

# Encerra watchdog anterior e wrappers cmd órfãos antes de limpar as portas
if (Test-Path $WatchdogPidFile) {
  $oldWpid = [int]((Get-Content $WatchdogPidFile -Raw -ErrorAction SilentlyContinue) -replace '\D', '')
  if ($oldWpid -gt 4) {
    Stop-Process -Id $oldWpid -Force -ErrorAction SilentlyContinue
  }
  Remove-Item $WatchdogPidFile -Force -ErrorAction SilentlyContinue
}
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
  $_.ProcessId -ne $PID -and ($_.CommandLine -match 'studio-watchdog\.ps1|studio_daemon\.py')
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

foreach ($p in @($Port, $DaemonPort)) {
  $conns = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    if ($c.OwningProcess -gt 4) {
      Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    }
  }
}
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'stone-studio|window-position=-2400' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-Process -Name 'cloudflared' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

# Localiza ou baixa cloudflared oficial
$CfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($CfCmd) {
  $CloudflaredExe = $CfCmd.Source
} else {
  $CloudflaredExe = Join-Path $BinDir 'cloudflared.exe'
  if (-not (Test-Path $CloudflaredExe)) {
    Write-Host '☁️ Baixando binário oficial do Cloudflare Tunnel...' -ForegroundColor Cyan
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $CloudflaredExe -UseBasicParsing
  }
}

# Gera token criptográfico da sessão
if (-not $env:STUDIO_TOKEN) {
  $bytes = New-Object byte[] 12
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $Token = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
} else {
  $Token = $env:STUDIO_TOKEN
}

$env:STUDIO_MODE = '1'
$env:STUDIO_TOKEN = $Token
$env:STUDIO_PORT = "$Port"
$env:STUDIO_DAEMON_PORT = "$DaemonPort"
$env:PORT = "$Port"

$DaemonLog = Join-Path $RuntimeDir 'daemon.log'
$DaemonErr = Join-Path $RuntimeDir 'daemon.err.log'
$ServerLog = Join-Path $RuntimeDir 'server.log'
$ServerErr = Join-Path $RuntimeDir 'server.err.log'
$CfLog = Join-Path $RuntimeDir 'cloudflared.log'
$CfErr = Join-Path $RuntimeDir 'cloudflared.err.log'
$UrlFile = Join-Path $RuntimeDir 'active-url.txt'
foreach ($lf in @($UrlFile, $CfLog, $CfErr, $DaemonErr, $ServerErr)) {
  if (Test-Path $lf) { Remove-Item $lf -Force -ErrorAction SilentlyContinue }
}

# Spawna processos via WMI (Win32_Process.Create) fora do Job Object do terminal para NUNCA fecharem sozinhos!
function Start-DetachedWmi([string]$innerCmd) {
  $si = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly
  $fullCmd = "cmd.exe /d /s /c `"set STUDIO_MODE=1&& set STUDIO_TOKEN=$Token&& set STUDIO_PORT=$Port&& set STUDIO_DAEMON_PORT=$DaemonPort&& set PORT=$Port&& $innerCmd`""
  $res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine = $fullCmd
    CurrentDirectory = $Root
    ProcessStartupInformation = $si
  }
  if (-not $res -or $res.ReturnValue -ne 0) {
    throw "Falha ao criar processo WMI ($($res.ReturnValue)): $innerCmd"
  }
  return [int]$res.ProcessId
}

Write-Host '🔥 Subindo Daemon Aquecido Zero-Áudio fora do Job Object (WMI 24/7)...' -ForegroundColor Yellow
$null = Start-DetachedWmi "python -u scripts/studio/studio_daemon.py > `"$DaemonLog`" 2> `"$DaemonErr`""

for ($h = 0; $h -lt 25; $h++) {
  Start-Sleep -Milliseconds 400
  try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$DaemonPort/health" -UseBasicParsing -TimeoutSec 2
    if ($resp.StatusCode -eq 200) { break }
  } catch {}
}

Write-Host '⚡ Subindo Stone Studio Engine fora do Job Object (WMI 24/7)...' -ForegroundColor Yellow
$null = Start-DetachedWmi "node server.js > `"$ServerLog`" 2> `"$ServerErr`""

for ($s = 0; $s -lt 20; $s++) {
  Start-Sleep -Milliseconds 350
  try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/importador?key=$Token" -UseBasicParsing -TimeoutSec 2
    if ($resp.StatusCode -eq 200) { break }
  } catch {}
}

Write-Host '🌐 Abrindo Túnel HTTPS Público na Cloudflare (HTTP/2 Anti-Drop)...' -ForegroundColor Cyan
$null = Start-DetachedWmi "`"$CloudflaredExe`" tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:$Port > `"$CfLog`" 2> `"$CfErr`""

$TunnelBase = $null
for ($i = 0; $i -lt 45; $i++) {
  Start-Sleep -Milliseconds 750
  foreach ($lf in @($CfErr, $CfLog)) {
    if (Test-Path $lf) {
      $raw = [string](Get-Content $lf -Raw -ErrorAction SilentlyContinue)
      $m = [regex]::Match($raw, '(https://[a-z0-9-]+\.trycloudflare\.com)')
      if ($m.Success) {
        $TunnelBase = $m.Groups[1].Value
        break
      }
    }
  }
  if ($TunnelBase) { break }
}

if (-not $TunnelBase) {
  throw 'Não foi possível capturar a URL do Cloudflare Tunnel em 34s.'
}

$StudioUrl = "$TunnelBase/importador?key=$Token"
Set-Content -Path $UrlFile -Value $StudioUrl -Encoding UTF8
try { Set-Clipboard -Value $StudioUrl } catch {}
try {
  $syncBody = @{ studio_url = $StudioUrl; studio_updated_at = (Get-Date).ToString('o') } | ConvertTo-Json -Compress
  Invoke-RestMethod -Uri 'https://ttshopbr.vercel.app/api/admin-config' -Method Post -ContentType 'application/json' -Body $syncBody -TimeoutSec 8 | Out-Null
  Write-Host '☁️ Link do Stone Studio sincronizado automaticamente no Painel Admin (/admin)!' -ForegroundColor Green
} catch {}

# Sobe o Supervisor Watchdog 24/7 também via WMI (100% independente do terminal)
$wdSi = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly
$wdCmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$WatchdogScript`" -Port $Port -DaemonPort $DaemonPort -Token `"$Token`" -CloudflaredExe `"$CloudflaredExe`""
$wdRes = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
  CommandLine = $wdCmd
  CurrentDirectory = $Root
  ProcessStartupInformation = $wdSi
}

Write-Host ''
Write-Host '====================================================================' -ForegroundColor Green
Write-Host '🚀 STONE STUDIO AO VIVO 24/7 (WMI IMORTAL + CLOUDFLARE HTTP/2)' -ForegroundColor Green
Write-Host "👉 $StudioUrl" -ForegroundColor White
Write-Host "🛡️ Watchdog Auto-Heal WMI PID: $($wdRes.ProcessId)" -ForegroundColor Cyan
Write-Host '📋 (Link já copiado automático pro seu Ctrl+V!)' -ForegroundColor DarkGray
Write-Host '====================================================================' -ForegroundColor Green
Write-Host ''

if ($Detach) {
  return
}

Write-Host 'Pressione Ctrl+C para sair do console (os serviços continuarão ativos 24/7 em segundo plano).' -ForegroundColor DarkGray
while ($true) {
  Start-Sleep -Seconds 5
}
