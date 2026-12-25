param(
    [ValidateSet('Start', 'Stop')][string]$Action = 'Start',
    [switch]$OpenBrowser
)
$ErrorActionPreference = 'Stop'
$gameRoot = Split-Path $PSScriptRoot -Parent
$serverFile = Join-Path $gameRoot 'server.cjs'
$runtimeDir = Join-Path $gameRoot '.runtime'
$nodeFile = Join-Path $runtimeDir 'node.exe'
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
# Use the absolute server path so we can identify only this game's process.
$gameProcesses = @(Get-CimInstance Win32_Process -Filter "name='node.exe'" |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains('"' + $serverFile + '"') })
if ($Action -eq 'Stop') {
    foreach ($gameProcess in $gameProcesses) {
        $processId = $gameProcess.ProcessId
        $stopRequest = Join-Path $runtimeDir "stop-$processId.request"
        try {
            New-Item -ItemType File -Path $stopRequest -Force | Out-Null
            Wait-Process -Id $processId -Timeout 20 -ErrorAction Stop
        } catch {
            if (Get-Process -Id $processId -ErrorAction SilentlyContinue) {
                throw 'Wormate did not finish stopping. It was left running to protect pending scores. Check .runtime/server-error.log.'
            }
        } finally {
            Remove-Item -LiteralPath $stopRequest -ErrorAction SilentlyContinue
        }
    }
    Write-Output 'Wormate background server stopped. Automatic start at Windows sign-in remains enabled.'
    exit
}
if ($gameProcesses.Count -eq 0) {
    if (!(Test-Path -LiteralPath $nodeFile)) {
        $sourceNode = (Get-Command node -ErrorAction Stop).Source
        Copy-Item -LiteralPath $sourceNode -Destination $nodeFile
    }
    if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
        throw 'Port 3000 is already in use. Stop the existing server before starting the background server.'
    }
    $gameProcess = Start-Process -FilePath $nodeFile -ArgumentList ('"' + $serverFile + '"') `
        -WorkingDirectory $gameRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $runtimeDir 'server.log') `
        -RedirectStandardError (Join-Path $runtimeDir 'server-error.log')
}
$ready = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    try {
        $state = Invoke-RestMethod 'http://127.0.0.1:3000/api/state' -TimeoutSec 1
        if ($state.version -eq 4) { $ready = $true; break }
    } catch {}
    Start-Sleep -Milliseconds 200
}
if (!$ready) { throw 'Server failed to start. Check .runtime/server-error.log.' }
Write-Output 'Wormate is running in the background at http://localhost:3000.'
if ($OpenBrowser) { Start-Process 'http://localhost:3000' }
