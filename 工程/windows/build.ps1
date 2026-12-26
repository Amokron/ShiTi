[CmdletBinding()]
param([switch]$Test, [switch]$SyncQA,[switch]$ImportQA,[switch]$ImportFixture)
$ErrorActionPreference='Stop'
$lib=Join-Path $env:USERPROFILE '.nuget\packages\microsoft.web.webview2\1.0.2903.40'
if ($env:SHITI_WEBVIEW2_SDK) { $lib=$env:SHITI_WEBVIEW2_SDK }
if (!(Test-Path -LiteralPath (Join-Path $lib 'lib\net462\Microsoft.Web.WebView2.Core.dll'))) {
    throw 'Microsoft.Web.WebView2 1.0.2903.40 is required. See README.md.'
}
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$web=Join-Path $PSScriptRoot '..\web'
$site=Join-Path $web 'index.html'
$ico=Join-Path $web 'icon.ico'
$out=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\Windows'))
if ($ImportFixture) { $ImportQA=$true; $site=Join-Path $PSScriptRoot "fixture31.html" }
if ($ImportQA) {
    if ($SyncQA -or $Test) { throw 'Cannot combine ImportQA with other modes.' }
    $out=Join-Path $PSScriptRoot "import-bin"
}
if ($SyncQA) { $out=Join-Path $PSScriptRoot "qa-bin" }

if (!(Test-Path -LiteralPath $site -PathType Leaf)) { throw "Missing UI $site" }
$dll=Join-Path $out 'lib'
New-Item -ItemType Directory -Force -Path $dll | Out-Null
foreach ($file in @('LICENSE.txt','NOTICE.txt','lib\net462\Microsoft.Web.WebView2.Core.dll','lib\net462\Microsoft.Web.WebView2.WinForms.dll','runtimes\win-x64\native\WebView2Loader.dll')) {
    Copy-Item -LiteralPath (Join-Path $lib $file) -Destination $dll -Force
}
$exe=Join-Path $out '拾题.exe'
$opts=@('/nologo','/target:winexe','/platform:x64','/codepage:65001','/optimize+','/debug-',
    "/out:$exe","/win32manifest:$PSScriptRoot\app.manifest","/resource:$site,index.html",
    '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Web.Extensions.dll','/reference:System.Security.dll',
    "/reference:$dll\Microsoft.Web.WebView2.Core.dll","/reference:$dll\Microsoft.Web.WebView2.WinForms.dll")
if ($ImportQA) { $opts+='/define:TEST_IMPORT' }
if ($SyncQA) { $opts+='/define:TEST_SYNC' }
if (Test-Path -LiteralPath $ico) { $opts+="/win32icon:$ico" } else { throw "Missing app icon $ico" }
& $csc @opts "$PSScriptRoot\Desktop.cs" "$PSScriptRoot\Check.cs" "$PSScriptRoot\StudyClient.cs" "$PSScriptRoot\EdgeInbox.cs" "$PSScriptRoot\Loopback.cs" "$PSScriptRoot\EdgeProtocol.cs"
if ($LASTEXITCODE) { throw 'Compilation failed.' }
if (!$SyncQA) {
    $common=@('/nologo','/platform:x64','/codepage:65001','/optimize+','/debug-',
        "/win32manifest:$PSScriptRoot\app.manifest",
        '/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',
        '/reference:Microsoft.CSharp.dll')
    if ($ImportQA) { $common+='/define:TEST_IMPORT' }
    if (Test-Path -LiteralPath $ico) { $common+="/win32icon:$ico" }
    & $csc @common '/target:exe' "/out:$dll\ShitiEdge.exe" "$PSScriptRoot\EdgeHost.cs" "$PSScriptRoot\EdgeProtocol.cs"
    if ($LASTEXITCODE) { throw 'Compiling native messaging host failed.' }
    foreach ($mode in '连接','断开') {
        $flags=@('/target:winexe')
        if ($mode -eq '断开') { $flags+='/define:DISCONNECT' }
        & $csc @common @flags "/out:$out\${mode}Edge.exe" "$PSScriptRoot\EdgeRegistration.cs" "$PSScriptRoot\EdgeProtocol.cs"
        if ($LASTEXITCODE) { throw 'Compiling connector failed.' }
    }
}
Get-FileHash -LiteralPath $site,$exe | Format-List Path,Hash
if ($Test) {
    foreach ($stage in @('write','read')) {
        $p=Start-Process -FilePath $exe -WindowStyle Hidden -WorkingDirectory $PSScriptRoot -ArgumentList "--qa-$stage" -PassThru
        if (!$p.WaitForExit(30000)) { throw "Timed out at $stage, pid $($p.Id)" }
        if ($p.ExitCode -ne 0) {
            Get-Content -LiteralPath "$PSScriptRoot\qa\error.txt" -Encoding UTF8 -ErrorAction SilentlyContinue
            throw "Test stage $stage failed. Exit code $($p.ExitCode)"
        }
        Get-Content -LiteralPath "$PSScriptRoot\qa\$stage.log" -Encoding UTF8
    }
}
