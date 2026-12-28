# Heme Windows installer — downloads a self-contained prebuilt `heme.exe` (and optionally `heme-server.exe`) from GitHub Releases.
# Usage:
#   irm https://heme.cc/install.ps1 | iex
#   $env:HEME_SERVER = "1"; irm https://heme.cc/install.ps1 | iex
#   $env:HEME_VERSION = "v0.6.0"; irm https://heme.cc/install.ps1 | iex

$ErrorActionPreference = "Stop"

$Repo = "DuoSRX/heme"
$Version = if ($env:HEME_VERSION) { $env:HEME_VERSION } else { "" }
$InstallDir = if ($env:HEME_INSTALL_DIR) { $env:HEME_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA "heme\bin" }
$WithServer = ($env:HEME_SERVER -eq "1" -or $env:HEME_SERVER -eq "true")

if (-not $Version) {
    $resp = Invoke-WebRequest -Uri "https://github.com/$Repo/releases/latest" -MaximumRedirection 0 -ErrorAction SilentlyContinue
    if ($resp -and $resp.Headers.Location) {
        $Version = ($resp.Headers.Location -split "/")[-1]
    }
    if (-not $Version -or $Version -eq "latest") {
        $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest"
        $Version = $rel.tag_name
    }
}

if (-not $Version) {
    throw "Failed to resolve latest release tag. Set `$env:HEME_VERSION and retry."
}
if (-not $Version.StartsWith("v")) {
    $Version = "v$Version"
}

$Target = "windows-x86_64"
$BaseUrl = "https://github.com/$Repo/releases/download/$Version"
$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("heme-install-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
    $SumsPath = Join-Path $TmpDir "SHA256SUMS.txt"
    $HasSums = $false
    try {
        Invoke-WebRequest -Uri "$BaseUrl/SHA256SUMS.txt" -OutFile $SumsPath
        $HasSums = $true
    } catch [System.Net.WebException] {
        # Continue if SHA256SUMS.txt is absent on a draft/custom tag.
    }

    $Bins = @("heme")
    if ($WithServer) { $Bins += "heme-server" }
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

    foreach ($BinName in $Bins) {
        $Archive = "$BinName-$Version-$Target.zip"
        $ArchivePath = Join-Path $TmpDir $Archive
        Write-Host "Downloading $Archive ($Version)..."
        Invoke-WebRequest -Uri "$BaseUrl/$Archive" -OutFile $ArchivePath

        if ($HasSums) {
            $line = Get-Content $SumsPath | Where-Object { $_ -match "\s+$([regex]::Escape($Archive))$" } | Select-Object -First 1
            if ($line) {
                $expected = ($line -split "\s+")[0].ToLowerInvariant()
                $actual = (Get-FileHash -Path $ArchivePath -Algorithm SHA256).Hash.ToLowerInvariant()
                if ($actual -ne $expected) {
                    throw "SHA-256 mismatch for $Archive (expected $expected, got $actual)"
                }
                Write-Host "Verified SHA-256 checksum for $Archive."
            }
        }

        Expand-Archive -Path $ArchivePath -DestinationPath $TmpDir -Force
        $ExeSrc = Join-Path $TmpDir "$BinName-$Version-$Target\$BinName.exe"
        if (-not (Test-Path $ExeSrc)) {
            throw "Expected $BinName.exe not found inside archive."
        }
        $ExeDst = Join-Path $InstallDir "$BinName.exe"
        Copy-Item -Path $ExeSrc -Destination $ExeDst -Force
        $verOut = & $ExeDst --version
        Write-Host "Installed $verOut to $ExeDst"
    }

    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $segments = if ($userPath) { $userPath -split ";" } else { @() }
    if ($segments -notcontains $InstallDir) {
        $newPath = if ($userPath) { "$userPath;$InstallDir" } else { $InstallDir }
        [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
        $env:Path = "$env:Path;$InstallDir"
        Write-Host "Added $InstallDir to your User PATH (restart open terminals to pick it up)."
    }
} finally {
    Remove-Item -Path $TmpDir -Recurse -Force -ErrorAction SilentlyContinue
}
