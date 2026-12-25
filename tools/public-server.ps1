param([ValidateSet('Start','Stop')][string]$Action='Start')
$ErrorActionPreference='Stop'
$gameRoot=Split-Path $PSScriptRoot -Parent
$runtimeDir=Join-Path $gameRoot '.runtime'
$tunnelFile=Join-Path $runtimeDir 'cloudflared.exe'
$urlFile=Join-Path $runtimeDir 'public-url.txt'
$logFile=Join-Path $runtimeDir 'tunnel-error.log'
$tunnelProcesses=@(Get-CimInstance Win32_Process -Filter "name='cloudflared.exe'" |
    Where-Object { $_.ExecutablePath -eq $tunnelFile })
if($Action -eq 'Stop'){
    foreach($tunnelProcess in $tunnelProcesses){Stop-Process -Id $tunnelProcess.ProcessId}
    if(Test-Path -LiteralPath $urlFile){Remove-Item -LiteralPath $urlFile}
    Write-Output 'Public link stopped. The local game is still running.'
    exit
}
& (Join-Path $PSScriptRoot 'background-server.ps1')
if($tunnelProcesses.Count -eq 0){
    if(!(Test-Path -LiteralPath $tunnelFile)){
        Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $tunnelFile
    }
    if(Test-Path -LiteralPath $urlFile){Remove-Item -LiteralPath $urlFile}
    $tunnelProcess=Start-Process -FilePath $tunnelFile -ArgumentList @('tunnel','--no-autoupdate','--url','http://127.0.0.1:3000','--http-host-header','wormate-public','--protocol','http2') `
        -WorkingDirectory $gameRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $runtimeDir 'tunnel.log') -RedirectStandardError $logFile
}
for($attempt=0;$attempt -lt 100;$attempt++){
    if(Test-Path -LiteralPath $logFile){
        $tunnelLog=Get-Content -LiteralPath $logFile -Raw
        if($tunnelLog -match 'https://[a-z0-9-]+\.trycloudflare\.com'){
            $publicUrl=$Matches[0]
            Set-Content -LiteralPath $urlFile -Value $publicUrl
            Write-Output "Share this game link: $publicUrl"
            Write-Output 'Keep your PC awake. Restarting the public link creates a different URL. Use localhost:3000 for your admin panel.'
            exit
        }
    }
    Start-Sleep -Milliseconds 400
}
throw 'Public link did not start. Check .runtime/tunnel-error.log.'
