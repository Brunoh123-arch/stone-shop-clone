param(
  [int]$Port = 3333,
  [int]$DaemonPort = 3334,
  [string]$Token = '',
  [string]$CloudflaredExe = ''
)

$ErrorActionPreference = 'SilentlyContinue'
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$RuntimeDir = Join-Path $env:LOCALAPPDATA 'stone-studio'
if (-not (Test-Path $RuntimeDir)) {
  New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
}

$WatchdogPidFile = Join-Path $RuntimeDir 'watchdog.pid'
$WatchdogLog = Join-Path $RuntimeDir 'watchdog.log'
Set-Content -Path $WatchdogPidFile -Value "$PID" -Encoding UTF8

$DaemonLog = Join-Path $RuntimeDir 'daemon.log'
$DaemonErr = Join-Path $RuntimeDir 'daemon.err.log'
$ServerLog = Join-Path $RuntimeDir 'server.log'
$ServerErr = Join-Path $RuntimeDir 'server.err.log'
$CfLog = Join-Path $RuntimeDir 'cloudflared.log'
$CfErr = Join-Path $RuntimeDir 'cloudflared.err.log'
$UrlFile = Join-Path $RuntimeDir 'active-url.txt'

function Write-WatchLog([string]$msg) {
  $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
  Add-Content -Path $WatchdogLog -Value "[$ts] $msg" -Encoding UTF8
}

function Start-DetachedWmi([string]$innerCmd) {
  $si = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly
  $fullCmd = "cmd.exe /d /s /c `"set STUDIO_MODE=1&& set STUDIO_TOKEN=$Token&& set STUDIO_PORT=$Port&& set STUDIO_DAEMON_PORT=$DaemonPort&& set PORT=$Port&& $innerCmd`""
  $res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine = $fullCmd
    CurrentDirectory = $Root
    ProcessStartupInformation = $si
  }
  if ($res -and $res.ReturnValue -eq 0) {
    return [int]$res.ProcessId
  }
  return 0
}

function Test-HttpOk([string]$url) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    return ($r.StatusCode -ge 200 -and $r.StatusCode -lt 400)
  } catch {
    return $false
  }
}

function Test-PortListening([int]$p) {
  $c = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
  return ($null -ne $c)
}

function Stop-PortListener([int]$p) {
  $conns = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    if ($c.OwningProcess -gt 4) {
      Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    }
  }
}

Write-WatchLog "Watchdog WMI 24/7 ativo (PID=$PID, Port=$Port, DaemonPort=$DaemonPort)"

$daemonFailStreak = 0
$serverFailStreak = 0

while ($true) {
  Start-Sleep -Seconds 5

  # 1. Supervisiona Daemon Python (porta 3334)
  $daemonOk = (Test-PortListening $DaemonPort) -and (Test-HttpOk "http://127.0.0.1:$DaemonPort/health")
  if (-not $daemonOk) {
    $daemonFailStreak++
    if (-not (Test-PortListening $DaemonPort) -or $daemonFailStreak -ge 3) {
      Write-WatchLog "Auto-curando studio_daemon.py (streak=$daemonFailStreak)..."
      Stop-PortListener $DaemonPort
      $null = Start-DetachedWmi "python -u scripts/studio/studio_daemon.py > `"$DaemonLog`" 2> `"$DaemonErr`""
      $daemonFailStreak = 0
      Start-Sleep -Seconds 3
    }
  } else {
    $daemonFailStreak = 0
  }

  # 2. Supervisiona Node Server (porta 3333) preservando STUDIO_TOKEN
  $serverOk = (Test-PortListening $Port) -and (Test-HttpOk "http://127.0.0.1:$Port/importador?key=$Token")
  if (-not $serverOk) {
    $serverFailStreak++
    if (-not (Test-PortListening $Port) -or $serverFailStreak -ge 3) {
      Write-WatchLog "Auto-curando server.js preservando STUDIO_TOKEN (streak=$serverFailStreak)..."
      Stop-PortListener $Port
      $null = Start-DetachedWmi "node server.js > `"$ServerLog`" 2> `"$ServerErr`""
      $serverFailStreak = 0
      Start-Sleep -Seconds 2
    }
  } else {
    $serverFailStreak = 0
  }

  # 3. Supervisiona Cloudflare Tunnel (protocolo HTTP/2 ultra-estável)
  $cfProc = Get-Process -Name 'cloudflared' -ErrorAction SilentlyContinue
  if (-not $cfProc) {
    Write-WatchLog "cloudflared ausente — recriando túnel HTTPS (--protocol http2)..."
    if (Test-Path $CfErr) { Remove-Item $CfErr -Force -ErrorAction SilentlyContinue }
    if (Test-Path $CfLog) { Remove-Item $CfLog -Force -ErrorAction SilentlyContinue }
    $null = Start-DetachedWmi "`"$CloudflaredExe`" tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:$Port > `"$CfLog`" 2> `"$CfErr`""
    $newBase = $null
    for ($i = 0; $i -lt 35; $i++) {
      Start-Sleep -Milliseconds 750
      foreach ($lf in @($CfErr, $CfLog)) {
        if (Test-Path $lf) {
          $raw = [string](Get-Content $lf -Raw -ErrorAction SilentlyContinue)
          $m = [regex]::Match($raw, '(https://[a-z0-9-]+\.trycloudflare\.com)')
          if ($m.Success) { $newBase = $m.Groups[1].Value; break }
        }
      }
      if ($newBase) { break }
    }
    if ($newBase) {
      $newUrl = "$newBase/importador?key=$Token"
      Set-Content -Path $UrlFile -Value $newUrl -Encoding UTF8
      Write-WatchLog "Novo túnel ativo e sincronizado: $newUrl"
      try {
        $syncBody = @{ studio_url = $newUrl; studio_updated_at = (Get-Date).ToString('o') } | ConvertTo-Json -Compress
        Invoke-RestMethod -Uri 'https://ttshopbr.vercel.app/api/admin-config' -Method Post -ContentType 'application/json' -Body $syncBody -TimeoutSec 8 | Out-Null
      } catch {}
    }
  }
}
