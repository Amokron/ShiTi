$ErrorActionPreference='Stop'
$root = [IO.Path]::GetFullPath( "$PSScriptRoot\..\..\..\本地解析")
New-Item -ItemType Directory -Force -Path $root | Out-Null
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
foreach($entry in @('启动解析','停止解析')){
    $opts=@('/nologo','/target:winexe','/platform:x64','/codepage:65001','/optimize+','/debug-',"/out:$root\$entry.exe","/win32icon:$PSScriptRoot\..\..\web\icon.ico",'/reference:System.Web.Extensions.dll')
    if($entry -eq '停止解析'){$opts+='/define:STOP'}
    & $csc @opts "$PSScriptRoot\LocalModel.cs"
    if($LASTEXITCODE){throw 'launcher build failed'}
}

& $csc '/nologo' '/target:exe' '/platform:x64' '/codepage:65001' '/optimize+' '/debug-' "/out:$root\准备模型.exe" "/win32icon:$PSScriptRoot\..\..\web\icon.ico" "$PSScriptRoot\PrepareModel.cs"
if($LASTEXITCODE){throw 'model setup build failed'}
