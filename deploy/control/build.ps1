# Builds PersonalControl.exe with the C# compiler that ships with Windows
# (.NET Framework 4), so no SDK is needed. Run it again after editing
# PersonalControl.cs. -Shortcuts also adds Desktop and Start menu shortcuts.
[CmdletBinding()]
param([switch]$Shortcuts)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path -LiteralPath $csc)) { throw "C# compiler not found at $csc" }

# App icon: a green ">_" prompt on a dark tile, stored as a PNG inside an .ico.
Add-Type -AssemblyName System.Drawing
$icon = Join-Path $here "app.ico"
$size = 256
$bitmap = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$r = 48
$path.AddArc(8, 8, $r, $r, 180, 90); $path.AddArc($size - 8 - $r, 8, $r, $r, 270, 90)
$path.AddArc($size - 8 - $r, $size - 8 - $r, $r, $r, 0, 90); $path.AddArc(8, $size - 8 - $r, $r, $r, 90, 90)
$path.CloseFigure()
$g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 6, 14, 10))), $path)
$g.DrawPath((New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 34, 197, 94)), 8), $path)
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 74, 222, 128)), 22
$pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round; $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$g.DrawLines($pen, [System.Drawing.Point[]]@((New-Object System.Drawing.Point 66, 78), (New-Object System.Drawing.Point 122, 128), (New-Object System.Drawing.Point 66, 178)))
$g.DrawLine($pen, 140, 182, 196, 182)
$g.Dispose()
$png = New-Object System.IO.MemoryStream
$bitmap.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
$bitmap.Dispose()
$bytes = $png.ToArray()
$ico = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $ico
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]1)          # header: icon, 1 image
$w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0) # 256x256, no palette
$w.Write([UInt16]1); $w.Write([UInt16]32)                                 # planes, bits per pixel
$w.Write([UInt32]$bytes.Length); $w.Write([UInt32]22)                     # size, offset
$w.Write($bytes); $w.Flush()
[System.IO.File]::WriteAllBytes($icon, $ico.ToArray())

$exe = Join-Path $here "PersonalControl.exe"
$running = Get-Process PersonalControl -ErrorAction SilentlyContinue
if ($running) { $running | Stop-Process -Force; Start-Sleep -Milliseconds 500 }

& $csc /nologo /target:winexe /optimize+ "/out:$exe" "/win32icon:$icon" `
    /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.ServiceProcess.dll `
    /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Security.dll `
    (Get-ChildItem -Path $here -Filter *.cs | ForEach-Object { $_.FullName })
if ($LASTEXITCODE -ne 0) { throw "Compile failed" }
Write-Host "Built $exe"

if ($Shortcuts) {
    $shell = New-Object -ComObject WScript.Shell
    foreach ($folder in @([Environment]::GetFolderPath("Desktop"), (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"))) {
        $link = $shell.CreateShortcut((Join-Path $folder "Personal Control.lnk"))
        $link.TargetPath = $exe
        $link.WorkingDirectory = $here
        $link.IconLocation = "$exe,0"
        $link.Description = "Start, stop and watch the Personal site"
        $link.Save()
        Write-Host "Shortcut: $folder"
    }
}
