# Installiert die Suite still, startet jede App zweimal mit Selbsttest und fotografiert den Bildschirm; danach Deinstallation prüfen.
param([string]$Out)
New-Item -ItemType Directory -Force $Out | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$setup = Get-ChildItem "$PSScriptRoot\..\..\release\windows\OpenSuite-Setup-*.exe" | Select-Object -First 1
Start-Process $setup.FullName '/S' -Wait
$dir = "$env:LOCALAPPDATA\Programs\OpenSuite"; $rep = [ordered]@{}; $run = Get-Random
foreach ($exe in Get-ChildItem "$dir\Open*.exe") {
  $res = @()
  foreach ($k in 1, 2) {
    $f = Join-Path $env:TEMP "st-$run-$($exe.BaseName)-$k.json"
    $p = Start-Process $exe.FullName -ArgumentList '--selftest', $f -PassThru
    foreach ($i in 1..80) { if (Test-Path $f) { break }; Start-Sleep -Milliseconds 500 }
    Start-Sleep 1
    if ($k -eq 1) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $bmp.Save("$Out\win-$($exe.BaseName).jpg", [Drawing.Imaging.ImageFormat]::Jpeg) }
    if (Test-Path $f) { $res += (Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json) } else { $res += @{ ok = $false; errors = @("kein Bericht, beendet=$($p.HasExited) code=$($p.ExitCode)") } }
    $p.CloseMainWindow() | Out-Null; if (-not $p.WaitForExit(6000)) { $p.Kill() }; Start-Sleep 1
  }
  $rep[$exe.BaseName] = $res; "$($exe.BaseName) $($res | ConvertTo-Json -Compress -Depth 5)"
}
Start-Process "$dir\Uninstall.exe" '/S' -Wait; Start-Sleep 4
$rep['_deinstalliert'] = -not (Test-Path "$dir\OpenDocs.exe"); $rep['_verknuepfungen_weg'] = -not (Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Open Suite")
[IO.File]::WriteAllText("$Out\win.json", ($rep | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
$bad = @($rep.Keys | Where-Object { $_ -notlike '_*' -and ($rep[$_] | Where-Object { -not $_.ok }) }); if ($bad.Count -or -not $rep['_deinstalliert']) { "FEHLER: $($bad -join ', ') deinstalliert=$($rep['_deinstalliert'])"; exit 1 }
