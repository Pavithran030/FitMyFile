param(
    [string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'

Push-Location (Join-Path $PSScriptRoot '../..')
try {
    $config = Get-Content -LiteralPath 'src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
    if (-not $OutputDirectory) {
        $OutputDirectory = Join-Path 'target/release-assets' $config.version
    }
    $metadata = cargo metadata --locked --no-deps --format-version 1
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not resolve the Cargo target directory.'
    }
    $targetDirectory = ($metadata | ConvertFrom-Json).target_directory
    $buildDirectory = Join-Path $targetDirectory 'release'
    $assetName = "FitMyFile_$($config.version)_x64"

    $installer = Join-Path $buildDirectory "bundle/nsis/$assetName-setup.exe"
    $msi = Join-Path $buildDirectory "bundle/msi/${assetName}_en-US.msi"
    $portableFiles = @(
        (Join-Path $buildDirectory 'fitmyfile.exe')
        'LICENSE'
        'THIRD_PARTY_NOTICES.md'
    )
    $webViewLoader = Join-Path $buildDirectory 'WebView2Loader.dll'
    if (Test-Path -LiteralPath $webViewLoader -PathType Leaf) {
        $portableFiles += $webViewLoader
    }

    foreach ($path in @($installer, $msi) + $portableFiles) {
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
            throw "Missing release input: $path"
        }
    }

    $output = New-Item -Path $OutputDirectory -ItemType Directory -Force
    $installer, $msi | Copy-Item -Destination $output.FullName
    $zip = Join-Path $output.FullName "$assetName-portable.zip"
    Compress-Archive -LiteralPath $portableFiles -DestinationPath $zip -Force

    $checksums = foreach ($name in @("$assetName-setup.exe", "${assetName}_en-US.msi", "$assetName-portable.zip") | Sort-Object) {
        $hash = Get-FileHash -LiteralPath (Join-Path $output.FullName $name) -Algorithm SHA256
        "$($hash.Hash.ToLowerInvariant())  $name"
    }
    $checksums | Set-Content -LiteralPath (Join-Path $output.FullName 'SHA256SUMS.txt') -Encoding ascii
}
finally {
    Pop-Location
}
